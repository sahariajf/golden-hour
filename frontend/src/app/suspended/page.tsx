import { AccessNotice } from "@/components/AccessNotice";

export default function SuspendedPage() {
  return (
    <AccessNotice title="Access for your bank is paused.">
      Please contact the admin. This page opens your cases by itself when access is back.
    </AccessNotice>
  );
}
