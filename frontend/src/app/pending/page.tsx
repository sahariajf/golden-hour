import { AccessNotice } from "@/components/AccessNotice";

export default function PendingPage() {
  return (
    <AccessNotice title="We are checking your request.">
      An admin must approve you first. This page opens your cases by itself when that is done.
    </AccessNotice>
  );
}
