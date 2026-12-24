import { useTranslations } from "next-intl";
import { SelectField } from "@/components/hotel/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RegisterSuggestionsDTO } from "@/lib/guest-register";

const ID_TYPES = ["kebele", "national", "passport", "driving", "other"] as const;

/** What the police register needs at a check-in: the document, where from and where to. */
export function RegisterFields({ nationality, suggestions }: { nationality: string | null; suggestions: RegisterSuggestionsDTO }) {
  const t = useTranslations("stay");
  return (
    <>
      <SelectField name="idType" label={t("idType")} defaultValue="kebele" options={ID_TYPES.map((v) => ({ value: v, label: t(`idTypes.${v}`) }))} />
      <div className="grid gap-2">
        <Label htmlFor="idNumber">{t("idNumber")}</Label>
        <Input id="idNumber" name="idNumber" autoComplete="off" required minLength={2} maxLength={40} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="nationality">{t("nationality")}</Label>
        <Input id="nationality" name="nationality" autoComplete="off" maxLength={60} defaultValue={nationality ?? t("nationalityDefault")} />
      </div>
      <fieldset className="grid gap-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-medium">{t("registerTitle")}</legend>
        <p className="text-sm text-muted-foreground">{t("registerHint")}</p>
        <SuggestInput name="comingFrom" label={t("comingFrom")} options={suggestions.comingFrom} />
        <SuggestInput name="goingTo" label={t("goingTo")} options={suggestions.goingTo} />
        <SuggestInput name="purpose" label={t("purpose")} options={suggestions.purpose} />
      </fieldset>
    </>
  );
}

/** Plain text input with the hotel's recent values offered as browser suggestions. */
function SuggestInput({ name, label, options }: { name: string; label: string; options: string[] }) {
  const listId = `${name}-recent`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} autoComplete="off" maxLength={80} list={options.length ? listId : undefined} />
      {options.length ? (
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
}
