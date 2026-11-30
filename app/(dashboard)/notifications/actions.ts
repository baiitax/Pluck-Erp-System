"use server";

import { revalidatePath } from "next/cache";

import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/notifications/notifications";

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const id = String(formData.get("notificationId") ?? "").trim();
  if (!id) return;
  await markNotificationRead(id);
  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  await markAllNotificationsRead();
  revalidatePath("/notifications");
}
