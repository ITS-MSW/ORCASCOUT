"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IconWand, IconAlertCircle } from "@tabler/icons-react";
import { motion, AnimatePresence } from "framer-motion";

const formSchema = z.object({
  title: z.string().min(1, "Job title is required"),
  companyName: z.string().min(1, "Company name is required"),
  url: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  location: z.string().optional(),
  salary: z.string().optional(),
  remoteType: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export function AddJobDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [extractUrl, setExtractUrl] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("manual");

  const createJob = useMutation(api.jobs.create);
  const extractJobDetails = useAction(api.ai.extractJobDetails);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      companyName: "",
      url: "",
      location: "",
      salary: "",
      remoteType: "",
      notes: "",
    },
  });

  const handleExtract = async () => {
    if (!extractUrl.trim()) {
      setExtractError("Please enter a URL");
      return;
    }

    setIsExtracting(true);
    setExtractError(null);

    try {
      const result = await extractJobDetails({ url: extractUrl });

      // Pre-fill the form with extracted data
      form.setValue("title", result.title || "");
      form.setValue("companyName", result.companyName || "");
      form.setValue("url", result.url || extractUrl);
      form.setValue("location", result.location || "");
      form.setValue("salary", result.salary || "");
      form.setValue("remoteType", result.remoteType || "");
      if (result.description) {
        form.setValue("notes", result.description);
      }

      // Switch to manual tab to show filled form
      setActiveTab("manual");
    } catch (error) {
      console.error("Extraction failed:", error);
      setExtractError(
        error instanceof Error ? error.message : "Failed to extract job details"
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const onSubmit = async (values: FormValues) => {
    try {
      await createJob({
        title: values.title,
        companyName: values.companyName,
        url: values.url || undefined,
        location: values.location || undefined,
        salary: values.salary || undefined,
        remoteType: values.remoteType || undefined,
        notes: values.notes || undefined,
      });
      form.reset();
      setExtractUrl("");
      setExtractError(null);
      setActiveTab("manual");
      setOpen(false);
    } catch (error) {
      console.error("Failed to create job:", error);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      // Reset state when closing
      form.reset();
      setExtractUrl("");
      setExtractError(null);
      setActiveTab("manual");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add New Job</DialogTitle>
          <DialogDescription>
            Add a job application to track in your pipeline
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="autofill" className="gap-2">
              <IconWand className="h-4 w-4" />
              Auto-fill from URL
            </TabsTrigger>
            <TabsTrigger value="manual">Manual Entry</TabsTrigger>
          </TabsList>

          <TabsContent value="autofill" className="space-y-4 pt-4">
            <div className="space-y-3">
              <div className="space-y-2">
                <label className="text-sm font-medium">Job Posting URL</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://careers.company.com/job/123"
                    value={extractUrl}
                    onChange={(e) => setExtractUrl(e.target.value)}
                    disabled={isExtracting}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleExtract();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    onClick={handleExtract}
                    disabled={isExtracting || !extractUrl.trim()}
                  >
                    {isExtracting ? (
                      <>
                        <Spinner className="mr-2 h-4 w-4" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <IconWand className="mr-2 h-4 w-4" />
                        Extract
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <AnimatePresence>
                {extractError && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Extraction failed</p>
                      <p className="text-destructive/80">{extractError}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                <p>
                  Paste a job posting URL and click Extract to automatically
                  fill in the job details.
                </p>
                <p className="mt-1 text-xs">
                  Works best with public job listings. Some sites may block
                  automated access.
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="manual" className="pt-4">
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Job Title *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Senior Frontend Developer"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="companyName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company *</FormLabel>
                        <FormControl>
                          <Input placeholder="Google" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="url"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Job URL</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://careers.company.com/job/123"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location</FormLabel>
                        <FormControl>
                          <Input placeholder="Rabat, Morocco" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="salary"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Salary</FormLabel>
                        <FormControl>
                          <Input placeholder="9k MAD - 16k MAD" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="remoteType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Remote Type</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select remote type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Remote">Remote</SelectItem>
                          <SelectItem value="Hybrid">Hybrid</SelectItem>
                          <SelectItem value="On-site">On-site</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Referral from John, hiring manager is Jane..."
                          rows={4}
                          className="max-h-60 overflow-y-auto"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? (
                      <>
                        <Spinner className="mr-2 h-4 w-4" />
                        Creating...
                      </>
                    ) : (
                      "Create Job"
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
