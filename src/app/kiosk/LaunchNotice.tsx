import { AppWindow, Gamepad2, LoaderCircle } from "lucide-react";
import type { LaunchNote } from "./hooks/useLaunch";
import { Notice } from "./Notice";
import { hideBrokenImage } from "./usePictures";

/** What is starting, or why it did not. */
export function LaunchNotice({ note, demo, dismiss }: { note: LaunchNote; demo: boolean; dismiss: () => void }) {
  const { error, text, tile } = note;
  const icon = tile?.cover ? (
    <>
      <Gamepad2 size={25} />
      <img key={tile.id} src={tile.cover} alt="" onError={hideBrokenImage} />
    </>
  ) : error ? (
    <AppWindow size={25} />
  ) : (
    <LoaderCircle size={23} className="animate-spin" />
  );
  return (
    <Notice
      label={!error ? "Launching" : demo ? "Demo mode" : "Launch failed"}
      title={tile?.name}
      error={error}
      dismiss={error ? dismiss : undefined}
      dismissLabel="Dismiss launch notification"
      icon={icon}
    >
      {text}
    </Notice>
  );
}
