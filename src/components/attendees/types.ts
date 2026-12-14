import type { AttendeeLogoPlate } from "@/constants";

export interface AttendeeView {
  id: number;
  name: string;
  descriptionSv: string;
  descriptionEn: string;
  industry: string;
  tags: string;
  contact: string;
  linkedin: string;
  logoPlate: AttendeeLogoPlate;
  image: string | null;
}
