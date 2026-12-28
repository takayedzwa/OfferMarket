import type { Metadata } from "next";

// Tokenised preference page — never index it or follow its links.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function EmailPreferencesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
