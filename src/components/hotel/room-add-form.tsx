"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { addRoomAction } from "@/actions/settings";
import { ActionForm } from "@/components/hotel/action-form";
import { SelectField } from "@/components/hotel/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { roomNumbers } from "@/lib/room-numbers";

/** One room or a whole floor: what will be added stands under the field before it is saved. */
export function RoomAddForm({ types, taken }: { types: { id: string; name: string }[]; taken: string[] }) {
  const t = useTranslations("settings");
  const [typed, setTyped] = useState("");
  const numbers = typed.trim() ? roomNumbers(typed) : null;
  const known = new Set(taken);
  const fresh = numbers?.filter((n) => !known.has(n)) ?? [];
  const there = numbers?.filter((n) => known.has(n)) ?? [];
  return (
    <ActionForm key={taken.length} action={addRoomAction} submitLabel={t("addRoomAction")}>
      <div className="grid gap-2">
        <Label htmlFor="roomNumber">{t("roomNumbers")}</Label>
        <Input id="roomNumber" name="number" autoComplete="off" required maxLength={300} value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby="roomNumberHint" className="num" />
        <p id="roomNumberHint" className="text-sm break-words text-muted-foreground" aria-live="polite">
          {numbers === null
            ? t(typed.trim() ? "roomNumbersWrong" : "roomNumbersHint")
            : [fresh.length > 1 ? t("roomsToAdd", { count: fresh.length, rooms: fresh.join(", ") }) : "", there.length > 0 ? t("roomsThere", { rooms: there.join(", ") }) : ""].filter(Boolean).join(" ")}
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="floor">{t("floor")}</Label>
        <Input id="floor" name="floor" autoComplete="off" maxLength={20} />
      </div>
      <SelectField name="roomType" label={t("roomType")} options={types.map((type) => ({ value: type.id, label: type.name }))} />
    </ActionForm>
  );
}
