import { v } from "convex/values";
import { action, mutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";

/**
 * Generate a personalized email for a job application
 */
export const generateEmail = action({
  args: {
    jobId: v.id("jobs"),
    cvId: v.optional(v.id("cv_versions")),
    tone: v.union(
      v.literal("professional"),
      v.literal("friendly"),
      v.literal("enthusiastic")
    ),
    additionalContext: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    // Fetch job details
    const job = await ctx.runQuery(api.jobs.get, {
      id: args.jobId,
    });

    if (!job) {
      throw new Error("Job not found");
    }

    // Fetch user profile
    const user = await ctx.runQuery(api.users.getByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      throw new Error("User not found");
    }

    // Fetch CV content if provided
    let cvText = "";
    if (args.cvId) {
      const cv = await ctx.runQuery(api.cvs.getCV, {
        cvId: args.cvId,
      });
      cvText = cv?.text || "";
    }

    // Build the prompt for Gemini
    const prompt = buildEmailPrompt({
      job,
      user,
      cvText,
      tone: args.tone,
      additionalContext: args.additionalContext,
    });

    // Call Gemini 2.5 Pro API
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY not configured");
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: prompt,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2000, // Increased to allow for thinking tokens
            },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log("Gemini API Response:", JSON.stringify(data, null, 2));

      const candidate = data.candidates?.[0];
      const generatedText = candidate?.content?.parts?.[0]?.text || "";

      if (!generatedText) {
        const finishReason = candidate?.finishReason;
        const safetyRatings = candidate?.safetyRatings;
        throw new Error(
          `No content generated. Finish reason: ${finishReason}. Safety ratings: ${JSON.stringify(
            safetyRatings
          )}`
        );
      }

      // Track usage
      await ctx.runMutation(internal.aiUsage.recordUsage, {
        userId: user._id,
        type: "email",
        jobId: args.jobId,
        tokensUsed: data.usageMetadata?.totalTokenCount || 0,
      });

      // Parse the generated email
      const emailParts = parseGeneratedEmail(generatedText);

      return {
        subject: emailParts.subject,
        body: emailParts.body,
        fullText: generatedText,
      };
    } catch (error) {
      console.error("Error generating email:", error);
      throw new Error(
        `Failed to generate email: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  },
});

/**
 * Extract job details from a URL or text using AI
 */
export const extractJobDetails = action({
  args: {
    url: v.optional(v.string()),
    text: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    if (!args.url && !args.text) {
      throw new Error("Either URL or text is required");
    }

    let contentToAnalyze = args.text || "";

    // If URL provided, fetch the HTML content
    if (args.url) {
      try {
        const response = await fetch(args.url, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch URL: ${response.status}`);
        }

        const html = await response.text();
        // Extract text content from HTML (simple extraction)
        contentToAnalyze = html
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .substring(0, 15000); // Limit to 15k chars
      } catch (error) {
        console.error("Error fetching URL:", error);
        throw new Error(
          `Could not fetch job page. Try pasting the job description text instead.`
        );
      }
    }

    // Call Gemini Flash for fast extraction
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY not configured");
    }

    const prompt = `You are a job posting parser. Extract the following information from this job posting.
Return ONLY a valid JSON object with these exact keys (use null for missing values):
{
  "title": "Job title",
  "companyName": "Company name",
  "location": "Location (city, country)",
  "salary": "Salary range if mentioned",
  "remoteType": "Remote, Hybrid, or On-site",
  "description": "Brief 2-3 sentence summary of the role"
}

Job posting content:
${contentToAnalyze}

Return ONLY the JSON object, no markdown formatting, no explanation.`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 1500,
            },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      const generatedText =
        data.candidates?.[0]?.content?.parts?.[0]?.text || "";

      // Clean up the response - remove markdown code blocks if present
      let cleanedText = generatedText
        .replace(/```json\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();

      // Parse the JSON response
      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("Could not parse AI response");
      }

      const extracted = JSON.parse(jsonMatch[0]);

      return {
        title: extracted.title || "",
        companyName: extracted.companyName || "",
        location: extracted.location || "",
        salary: extracted.salary || "",
        remoteType: extracted.remoteType || "",
        description: extracted.description || "",
        url: args.url || "",
      };
    } catch (error) {
      console.error("Error extracting job details:", error);
      throw new Error(
        `Failed to extract job details: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  },
});

/**
 * Compute fit score between a job and user's profile/CV
 */
export const computeFitScore = action({
  args: {
    jobId: v.id("jobs"),
    cvId: v.optional(v.id("cv_versions")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    // Fetch job details
    const job = await ctx.runQuery(api.jobs.get, { id: args.jobId });
    if (!job) {
      throw new Error("Job not found");
    }

    // Fetch user profile
    const user = await ctx.runQuery(api.users.getByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });
    if (!user) {
      throw new Error("User not found");
    }

    // Fetch CV content if provided
    let cvText = "";
    if (args.cvId) {
      const cv = await ctx.runQuery(api.cvs.getCV, { cvId: args.cvId });
      cvText = cv?.text || "";
    }

    // Build profile summary
    const profileSummary = `
Name: ${user.name}
Title: ${user.title || "Not specified"}
Skills: ${user.skills?.join(", ") || "Not specified"}
${cvText ? `\nCV Content:\n${cvText.substring(0, 3000)}` : ""}
    `.trim();

    // Build job summary
    const jobSummary = `
Position: ${job.title}
Company: ${job.companyName}
Location: ${job.location || "Not specified"}
Remote Type: ${job.remoteType || "Not specified"}
${job.notes ? `Job Description/Notes:\n${job.notes}` : ""}
    `.trim();

    // Call Gemini for fit score analysis
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY not configured");
    }

    const prompt = `You are a career advisor analyzing the fit between a candidate and a job position.

CANDIDATE PROFILE:
${profileSummary}

JOB DETAILS:
${jobSummary}

Analyze the fit and return ONLY a JSON object with:
{
  "score": <number 0-100>,
  "rationale": "<2-3 sentences explaining the score, highlighting key matches and gaps>"
}

Scoring guide:
- 80-100: Excellent fit, skills and experience match very well
- 60-79: Good fit, most requirements met with some gaps
- 40-59: Moderate fit, significant gaps but transferable skills
- 20-39: Poor fit, major skill or experience gaps
- 0-19: Not a match

Return ONLY the JSON object, no markdown formatting.`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1000,
            },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      const generatedText =
        data.candidates?.[0]?.content?.parts?.[0]?.text || "";

      // Clean and parse response
      const cleanedText = generatedText
        .replace(/```json\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();

      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error(
          "Failed to find JSON in fit score response:",
          cleanedText
        );
        throw new Error("Could not parse AI response");
      }

      const result = JSON.parse(jsonMatch[0]);
      const score = Math.min(100, Math.max(0, Number(result.score) || 0));
      const rationale = result.rationale || "Analysis complete.";

      // Save the fit score to the job
      await ctx.runMutation(api.jobs.updateFitScore, {
        jobId: args.jobId,
        fitScore: score,
        fitRationale: rationale,
      });

      return { score, rationale };
    } catch (error) {
      console.error("Error computing fit score:", error);
      throw new Error(
        `Failed to compute fit score: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  },
});

/**
 * Generate a personalized cover letter for a job application
 */
export const generateCoverLetter = action({
  args: {
    jobId: v.id("jobs"),
    cvId: v.id("cv_versions"), // Required for cover letters
    length: v.union(
      v.literal("short"),
      v.literal("medium"),
      v.literal("detailed")
    ),
    focusAreas: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    // Fetch job details
    const job = await ctx.runQuery(api.jobs.get, {
      id: args.jobId,
    });

    if (!job) {
      throw new Error("Job not found");
    }

    // Fetch user profile
    const user = await ctx.runQuery(api.users.getByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      throw new Error("User not found");
    }

    // Fetch CV content (required)
    const cv = await ctx.runQuery(api.cvs.getCV, {
      cvId: args.cvId,
    });

    // Use CV text if available, otherwise fallback to profile data
    let cvText = cv?.text || "";
    if (!cvText) {
      console.log("CV text not found, falling back to profile data");
      cvText = `
        Name: ${user.name}
        Title: ${user.title || "N/A"}
        Skills: ${user.skills?.join(", ") || "N/A"}
        Email: ${user.email}
      `;
    }

    // Build the prompt for Gemini
    const prompt = buildCoverLetterPrompt({
      job,
      user,
      cvText,
      length: args.length,
      focusAreas: args.focusAreas,
    });

    // Call Gemini 2.5 Pro API
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY not configured");
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: prompt,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens:
                args.length === "detailed"
                  ? 8000
                  : args.length === "medium"
                  ? 5000
                  : 3000,
            },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log("Gemini API Response:", JSON.stringify(data, null, 2));

      const candidate = data.candidates?.[0];
      const generatedText = candidate?.content?.parts?.[0]?.text || "";

      if (!generatedText) {
        const finishReason = candidate?.finishReason;
        const safetyRatings = candidate?.safetyRatings;
        throw new Error(
          `No content generated. Finish reason: ${finishReason}. Safety ratings: ${JSON.stringify(
            safetyRatings
          )}`
        );
      }

      // Track usage
      await ctx.runMutation(internal.aiUsage.recordUsage, {
        userId: user._id,
        type: "coverLetter",
        jobId: args.jobId,
        tokensUsed: data.usageMetadata?.totalTokenCount || 0,
      });

      return {
        content: generatedText,
      };
    } catch (error) {
      console.error("Error generating cover letter:", error);
      throw new Error(
        `Failed to generate cover letter: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  },
});

/**
 * Save generated content (email or cover letter)
 */
export const saveGeneratedContent = mutation({
  args: {
    jobId: v.id("jobs"),
    type: v.union(v.literal("email"), v.literal("coverLetter")),
    content: v.string(),
    subject: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) {
      throw new Error("User not found");
    }

    // Check if content already exists for this job and type
    const existing = await ctx.db
      .query("generated_content")
      .withIndex("by_job_and_type", (q) =>
        q.eq("jobId", args.jobId).eq("type", args.type)
      )
      .unique();

    if (existing) {
      // Update existing content
      await ctx.db.patch(existing._id, {
        content: args.content,
        subject: args.subject,
        createdAt: Date.now(), // Update timestamp
      });
      return existing._id;
    } else {
      // Create new content
      const id = await ctx.db.insert("generated_content", {
        userId: user._id,
        jobId: args.jobId,
        type: args.type,
        content: args.content,
        subject: args.subject,
        createdAt: Date.now(),
      });
      return id;
    }
  },
});

/**
 * Get generated content for a job
 */
export const getGeneratedContent = query({
  args: {
    jobId: v.id("jobs"),
    type: v.union(v.literal("email"), v.literal("coverLetter")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }

    const content = await ctx.db
      .query("generated_content")
      .withIndex("by_job_and_type", (q) =>
        q.eq("jobId", args.jobId).eq("type", args.type)
      )
      .unique();

    return content;
  },
});

// Helper functions

function buildEmailPrompt(params: {
  job: any;
  user: any;
  cvText: string;
  tone: "professional" | "friendly" | "enthusiastic";
  additionalContext?: string;
}): string {
  const { job, user, cvText, tone, additionalContext } = params;

  return `You are a professional career advisor helping a job seeker write an email to a recruiter.

Job Details:
- Company: ${job.companyName}
- Position: ${job.title}
${job.url ? `- Job URL: ${job.url}` : ""}
${job.location ? `- Location: ${job.location}` : ""}

User Profile:
- Name: ${user.name}
- Email: ${user.email}
- Phone: ${user.phone || "[Phone Number]"}
${user.portfolioUrl ? `- Portfolio/GitHub: ${user.portfolioUrl}` : ""}
${user.title ? `- Current Title: ${user.title}` : ""}
${
  user.skills && user.skills.length > 0
    ? `- Skills: ${user.skills.join(", ")}`
    : ""
}

${
  cvText
    ? `CV Summary (extract key relevant points):\n${cvText.substring(0, 1000)}`
    : ""
}

${additionalContext ? `Additional Context: ${additionalContext}` : ""}

Selected Tone: ${tone}

STRICTLY FOLLOW THESE RULES FOR THE EMAIL:
1. Keep it short, polite, and confident.
2. Mention the position title and company name.
3. Explicitly state that the CV and cover letter are attached.
4. Include availability for an interview.
5. Tone must be professional but warm, not robotic.
6. NO clichés like "I have the honor..." or overly formal archaic phrasing.
7. Optional: Include one short line showing relevance to the job/company.
8. End with the signature block:
   ${user.name}
   ${user.phone || "[Phone Number]"}
   ${user.email}
   ${user.portfolioUrl ? user.portfolioUrl : ""}

Format the response as:
Subject: [subject line]

[email body]`;
}

function buildCoverLetterPrompt(params: {
  job: any;
  user: any;
  cvText: string;
  length: "short" | "medium" | "detailed";
  focusAreas: string[];
}): string {
  const { job, user, cvText, length, focusAreas } = params;

  return `You are a professional career advisor helping a job seeker write a cover letter.

Job Details:
- Company: ${job.companyName}
- Position: ${job.title}
${job.url ? `- Job URL: ${job.url}` : ""}
${job.location ? `- Location: ${job.location}` : ""}
${job.notes ? `- Job Notes: ${job.notes}` : ""}

User Profile:
- Name: ${user.name}
- Email: ${user.email}
- Phone: ${user.phone || "[Phone Number]"}
${user.title ? `- Current Title: ${user.title}` : ""}
${
  user.skills && user.skills.length > 0
    ? `- Skills: ${user.skills.join(", ")}`
    : ""
}

CV Content:
${cvText}

Focus Areas:
${
  focusAreas.length > 0
    ? focusAreas.map((area, i) => `${i + 1}. ${area}`).join("\n")
    : "General experience and skills"
}

Length: ${length}

STRICTLY FOLLOW THESE RULES FOR THE COVER LETTER:

✅ STRUCTURE
1. Subject line (Objet)
2. Professional greeting
3. Paragraph 1: Who I am + what I’m applying for
4. Paragraph 2: Experience + relevant technologies (highlight real projects)
5. Paragraph 3: Relevant projects + results (emphasize autonomy, delivery, deadlines, collaboration)
6. Paragraph 4: Why this company + motivation
7. Closing line + availability
8. Signature

✅ TONE REQUIREMENTS
- Professional, confident, smooth, and natural.
- Assertive but not arrogant.
- NO exaggerated formal French/English phrasing.
- NO slang.
- NO stiff admin-style phrasing.
- NO begging for the job or sounding unsure.
- NO overuse of "I would like" or "I wish".
- Do NOT write like a student with no confidence.

✅ STYLE RULES
- Highlight real projects.
- Mention relevant tech stack naturally without listing it like a CV.
- Keep sentences clear and not too long.
- NO spelling or grammar mistakes.
- NO overuse of buzzwords.
- Do NOT copy CV bullet points.

✅ CUSTOMIZATION RULES
Adapt based on the job details:
- If React/Laravel/Full-Stack: Emphasize full-stack work and app features.
- If SEO/WordPress: Emphasize blog, optimization, on-page & technical SEO.
- If Maintenance/Support: Emphasize fixing bugs, evolving apps, reliability.
- If Branding/Content: Emphasize creativity, digital presence, visuals.
- If years of experience mentioned: Reposition as practical experience, real delivered projects, and ability to ramp up fast.

Generate a professional cover letter following these strict guidelines.`;
}

function parseGeneratedEmail(text: string): {
  subject: string;
  body: string;
} {
  const lines = text.split("\n");
  let subject = "";
  let body = "";
  let foundSubject = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.toLowerCase().startsWith("subject:")) {
      subject = line.substring(8).trim();
      foundSubject = true;
    } else if (foundSubject && line) {
      // Start collecting body after subject
      body = lines.slice(i).join("\n").trim();
      break;
    }
  }

  // Fallback if parsing fails
  if (!subject) {
    subject = "Application for Position";
  }
  if (!body) {
    body = text;
  }

  return { subject, body };
}
