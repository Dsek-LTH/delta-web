import { int, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { attendeeLogoPlates, deltaForceRoles } from "@/constants";

export const deltaForceTable = sqliteTable("delta_force_table", {
  id: int().primaryKey({ autoIncrement: true }),
  studentId: text().notNull().unique(),
  firstName: text().notNull(),
  lastName: text().notNull(),
  role: text({
    enum: deltaForceRoles,
  }).notNull(),
  sortOrder: int(),
  email: text().notNull().unique(),
  linkedin: text().notNull(),
  github: text(),
});

export const attendeesTable = sqliteTable("attendees_table", {
  id: int().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  descriptionSv: text().notNull(),
  descriptionEn: text().notNull(),
  industry: text().notNull(),
  tags: text().notNull(),
  contact: text().notNull(),
  linkedin: text().notNull(),
  logoPlate: text({ enum: attendeeLogoPlates }).notNull().default("light"),
});
