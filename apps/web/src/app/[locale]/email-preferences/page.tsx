"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { emailPreferencesApi } from "@/lib/api";

type Frequency = "AUTO" | "WEEKLY" | "MONTHLY" | "OFF";

interface EmailPreferences {
  emailMasked: string;
  digestFrequency: Frequency;
  nudgeConsent: boolean;
}

const FREQUENCIES: Frequency[] = ["AUTO", "WEEKLY", "MONTHLY", "OFF"];

export default function EmailPreferencesPage() {
  const t = useTranslations("emailPreferences");
  const [token, setToken] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<EmailPreferences | null>(null);
  const [frequency, setFrequency] = useState<Frequency>("AUTO");
  const [nudgeConsent, setNudgeConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read the token from the URL in an effect (not useSearchParams) so Next.js
  // does not require a Suspense boundary for this public page. New links put
  // the token in the fragment (never sent to servers); the query fallback keeps
  // older emails working. Strip it from the address bar/history afterwards.
  useEffect(() => {
    const fragment = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const value =
      new URLSearchParams(fragment).get("token") ||
      new URLSearchParams(window.location.search).get("token");

    if (!value) {
      setError(t("invalidToken"));
      setLoading(false);
      return;
    }

    window.history.replaceState(null, "", window.location.pathname);

    setToken(value);
    emailPreferencesApi
      .get(value)
      .then((res) => {
        setPrefs(res.data);
        setFrequency(res.data.digestFrequency);
        setNudgeConsent(res.data.nudgeConsent);
      })
      .catch(() => setError(t("invalidToken")))
      .finally(() => setLoading(false));
  }, [t]);

  const save = async (
    overrides?: Partial<{ digestFrequency: Frequency; nudgeConsent: boolean }>,
  ) => {
    if (!token) return;

    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const res = await emailPreferencesApi.update({
        token,
        digestFrequency: overrides?.digestFrequency ?? frequency,
        nudgeConsent: overrides?.nudgeConsent ?? nudgeConsent,
      });
      setPrefs(res.data);
      setFrequency(res.data.digestFrequency);
      setNudgeConsent(res.data.nudgeConsent);
      setMessage(
        (overrides?.digestFrequency ?? frequency) === "OFF" ? t("stopped") : t("saved"),
      );
    } catch {
      setError(t("saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center">
          <span className="text-xl font-bold text-gray-900">OfferMarket</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h1 className="text-2xl font-bold text-gray-900">{t("title")}</h1>
        <p className="mt-1 text-sm text-gray-600">{t("subtitle")}</p>

        {loading && <div className="mt-8 text-sm text-gray-500">{t("loading")}</div>}

        {!loading && error && !prefs && (
          <div className="mt-8 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
            <Link
              href="/login"
              className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline"
            >
              {t("login")}
            </Link>
          </div>
        )}

        {!loading && prefs && (
          <div className="mt-8 space-y-6">
            <p className="text-sm text-gray-500">{t("for", { email: prefs.emailMasked })}</p>

            <section className="bg-white rounded-xl border shadow-sm p-6">
              <h2 className="text-base font-semibold text-gray-900">{t("digestTitle")}</h2>
              <p className="mt-1 text-sm text-gray-500">{t("digestDescription")}</p>

              <div className="mt-4 space-y-3">
                {FREQUENCIES.map((value) => (
                  <label key={value} className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="digestFrequency"
                      value={value}
                      checked={frequency === value}
                      onChange={() => setFrequency(value)}
                      className="mt-1 h-4 w-4 text-blue-600"
                    />
                    <span>
                      <span className="block text-sm font-medium text-gray-900">
                        {t(`frequency.${value}.label`)}
                      </span>
                      <span className="block text-sm text-gray-500">
                        {t(`frequency.${value}.description`)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <section className="bg-white rounded-xl border shadow-sm p-6">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nudgeConsent}
                  onChange={(e) => setNudgeConsent(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded text-blue-600"
                />
                <span>
                  <span className="block text-sm font-medium text-gray-900">
                    {t("nudgeTitle")}
                  </span>
                  <span className="block text-sm text-gray-500">{t("nudgeDescription")}</span>
                </span>
              </label>
            </section>

            {message && (
              <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                {message}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => save()}
                disabled={saving}
                className="inline-flex justify-center bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? t("saving") : t("save")}
              </button>
              <button
                type="button"
                onClick={() => save({ digestFrequency: "OFF" })}
                disabled={saving}
                className="inline-flex justify-center border border-gray-300 bg-white text-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
              >
                {t("stop")}
              </button>
            </div>

            <Link
              href="/privacy/consent"
              className="inline-block text-sm text-blue-600 hover:underline"
            >
              {t("privacy")}
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
