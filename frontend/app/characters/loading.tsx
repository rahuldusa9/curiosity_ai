import { LoadingScreen } from "@/components/ui/LoadingScreen";

export default function CharactersLoading() {
  return (
    <LoadingScreen
      label="Companions"
      title="Loading your companions"
      subtitle="Checking your coin balance and unlocked characters."
    />
  );
}
