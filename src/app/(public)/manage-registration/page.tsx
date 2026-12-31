import type { Metadata } from "next";
import { PageIntro } from "@/app/components/EventPresentation";
import { RegistrationChangeForm } from "./RegistrationChangeForm";

export const metadata: Metadata = {
  title: "Manage Registration",
  description: "Ask Geeky MACET to review or update your Geekathon 2K27 registration.",
};

export default function ManageRegistrationPage() {
  return (
    <>
      <PageIntro
        label="Geekathon 2K27"
        title="Manage Registration"
        description="Ask the organizers to review your registration, update your student details, or change your competitions or Skill Issue? team."
      />
      <RegistrationChangeForm />
    </>
  );
}
