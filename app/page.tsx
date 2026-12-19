import { SignIn } from "@/components/auth/sign-in";

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return <SignIn searchParams={searchParams} />;
}
