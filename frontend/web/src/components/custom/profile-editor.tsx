import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { BoardStore } from "../../data/jobs";
import {
  profileOptions,
  saveProfile,
  type ProfileFields,
} from "../../data/profile";
import { useWorkspace } from "../../lib/workspace";
import { ProfileSettings } from "../devl/profile-settings";
import { Button } from "../ui/button";
import { LibraryMessage } from "./library-fields";
import { PageHeading } from "./page-heading";
import { SettingsNavigation } from "./settings-navigation";
import { LogoLoader } from "../animations/logo-loader";

function ProfileForm({
  initial,
  store,
}: {
  initial: ProfileFields;
  store: BoardStore;
}) {
  const formId = useId();
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: ProfileFields) => saveProfile(store, value),
    onSuccess: (_, value) => {
      cache.setQueryData(profileOptions(store).queryKey, value);
      toast.success("Profile saved");
    },
    onError: () => toast.error("Could not save your profile. Try again."),
  });
  return (
    <>
      <PageHeading
        title="Profile"
        action={
          <Button type="submit" form={formId} disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save profile"}
          </Button>
        }
      />
      <SettingsNavigation />
      <ProfileSettings
        initial={initial}
        formId={formId}
        saving={mutation.isPending}
        onSave={mutation.mutateAsync}
      />
    </>
  );
}

export function ProfileEditor() {
  const { store } = useWorkspace();
  const query = useQuery(profileOptions(store));
  if (query.isPending || query.isError)
    return (
      <>
        <PageHeading title="Profile" />
        {query.isPending ? (
          <LogoLoader label="Loading your profile" />
        ) : (
          <LibraryMessage retry={() => void query.refetch()}>
            Could not load your profile.
          </LibraryMessage>
        )}
      </>
    );
  return <ProfileForm key={store.scope} initial={query.data} store={store} />;
}
