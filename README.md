# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/995ace2e-d080-4181-9e69-071feedfa207

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/995ace2e-d080-4181-9e69-071feedfa207) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/995ace2e-d080-4181-9e69-071feedfa207) and click on Share -> Publish.

## Can I connect a custom domain to your Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)
# utft_v1

## Getting Started

### Prerequisites

- Node.js and npm installed ([install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating))
- MongoDB database available

### Installation

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i
```

### Environment Setup

Copy the environment variables into a `.env.local` file in the project root:

```env
MONGODB_URI=mongodb://localhost:27017/utft
NEXT_PUBLIC_APP_URL=https://your-domain.example
AAMARPAY_STORE_ID=your-store-id
AAMARPAY_SIGNATURE_KEY=your-signature-key
AAMARPAY_SANDBOX=true
CRON_SECRET=your-random-cron-secret
```

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the Next.js development server with auto-reloading. |
| `npm run build` | Build the Next.js application for production. |
| `npm run start` | Start the Next.js production server. |
| `npm run lint` | Run ESLint to check for code issues. |
| `npm run agenda:worker` | Run the Agenda cron worker for monthly installments. |
| `npm run clear` | Clear all documents from every MongoDB collection except `setting`. |

### Database Clearing CLI (`npm run clear`)

The `npm run clear` command runs a standalone TypeScript script (`scripts/clear-db.ts`) in the server-side Node.js environment.

What it does:
1. Connects to MongoDB using the project's existing `connectDB` utility.
2. Deletes all documents from every collection **except** the `setting` collection.
3. Leaves the `setting` collection completely untouched.
4. Does **not** drop the database or delete any collections.
5. Closes the MongoDB connection after execution.
6. Prints a success or error message.

Environment variables (`.env`, `.env.local`, etc.) are loaded automatically when running from the project root.

```sh
npm run clear
```

## AamarPay configuration

Add these server environment variables before using the payment form:

```env
AAMARPAY_STORE_ID=your-store-id
AAMARPAY_SIGNATURE_KEY=your-signature-key
AAMARPAY_SANDBOX=true
NEXT_PUBLIC_APP_URL=https://your-domain.example
CRON_SECRET=your-random-cron-secret
```

Set `AAMARPAY_SANDBOX=false` for live payments. `NEXT_PUBLIC_APP_URL` must be a public URL in deployed environments so AamarPay can reach the callback endpoint.

## Daily installment cron

The Vercel cron endpoint runs daily at midnight in `Asia/Dhaka`. Vercel schedules use UTC, so the configured schedule is `18:00 UTC`.

On the configured `default_due_day`, it creates a `due` installment for each member without an installment for the current month and year. The endpoint is protected by `CRON_SECRET`.
