import type { Me } from "@/lib/types";
import { ProfileMenu } from "./ProfileMenu";
import { SignOutButton } from "./SignOutButton";

/** Above the page on wide screens. On smaller ones the Sidebar is already on top, and holds the same two things. */
export function Navbar({ me }: { me: Me }) {
  return (
    <div className="sticky top-0 z-20 hidden h-(--navbar) items-center justify-end bg-dusk px-8 text-white lg:flex">
      <Account me={me} />
    </div>
  );
}

export function Account({ me }: { me: Me }) {
  return (
    <div className="relative flex items-center gap-2">
      <ProfileMenu me={me} />
      <SignOutButton variant="onDark" compact />
    </div>
  );
}
