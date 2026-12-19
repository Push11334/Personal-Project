import { PasswordForm } from "@/components/SettingsForms";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Change password" };

export default function PasswordPage() {
  return (
    <>
      <PageTitle title="Change password" />
      <PasswordForm />
    </>
  );
}
