# Changelog

All notable changes to this project will be documented in this file.

## [v1.2] - 2025-12-15

### ✨ Highlights

- **Smart Dashboard**: A brand new home for your job hunt with stats cards, recent activity, and quick actions.
- **AI-Powered Fit Score**: Instantly analyze how well a job matches your profile with a 0-100% score and rationale.
- **One-Click Job Extraction**: Auto-fill job details by simply pasting a URL.

### 🚀 New Features

- **Dashboard**:
  - Stat Cards: Total Jobs, Applied, Interviews, Offers.
  - Recent Activity Feed: Track your latest updates.
  - Quick Stats: Interview Rate, Offer Rate, etc.
- **Job Auto-Fill**:
  - Paste any job URL to extract Title, Company, Location, Salary, Remote Type, and Description.
  - Powered by Gemini 2.5 Flash for speed and accuracy.
- **Fit Score**:
  - "Calculate Fit Score" button in Job Detail Sheet.
  - Detailed AI rationale explaining matches and gaps.
  - Visual progress bar with color-coded scoring (Green/Yellow/Orange/Red).
- **Landing Page Announcement**: New badge highlighting v1.2 features.

### 🛠️ Improvements

- **Navigation**: "Dashboard" is now the primary landing page after login.
- **Performance**: Optimized stats queries with dedicated Convex indexes.
- **UX**: Smooth Framer Motion animations for cards and dialogs.

### 🐛 Bug Fixes

- Resolved route conflict between `(guest)` and `(app)` landing pages.
- Fixed Tailwind v4 gradient syntax in UI components.

