"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { authApi } from "@/lib/api";

type Frequency = "AUTO" | "WEEKLY" | "MONTHLY" | "OFF";

const FREQUENCIES: Frequency[] = ["AUTO", "WEEKLY", "MONTHLY", "OFF"];

/**
 * In-app cadence control. The profile-tips consent itself lives in the
 * DataSummaryCard (RETENTION_DIGEST); this card only changes how often the
 * factual summary is sent.
 */
export default function DigestFrequencyCard() {
  const t = useTranslations("emailPreferences");
  const { user, refreshUser } = useAuth();
  const [value, setValue] = useState<Frequency>(user?.digestFrequency ?? "AUTO");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.digestFrequency) setValue(user.digestFrequency);
  }, [user?.digestFrequency]);

  if (!user || user.role !== "WORKER") return null;

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await authApi.updateDigestFrequency(value);
      await refreshUser();
      setSaved(true);
    } catch {
      setError(t("saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white shadow rounded-lg">
      <div className="px-6 py-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900">{t("digestTitle")}</h3>
        <p className="mt-1 text-sm text-gray-500">{t("digestDescription")}</p>
      </div>

      <div className="px-6 py-4 space-y-3">
        {FREQUENCIES.map((frequency) => (
          <label key={frequency} className="flex items-start gap-3 cursor-pointer">
            <input
              type="radio"
              name="digest-frequency"
              value={frequency}
              checked={value === frequency}
              onChange={() => setValue(frequency)}
              className="mt-1 h-4 w-4 text-blue-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-900">
                {t(`frequency.${frequency}.label`)}
              </span>
              <span className="block text-sm text-gray-500">
                {t(`frequency.${frequency}.description`)}
              </span>
            </span>
          </label>
        ))}

        {saved && <p className="text-sm text-green-700">{t("saved")}</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}

        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-2 inline-flex bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? t("saving") : t("save")}
        </button>
      </div>
    </div>
  );
}
