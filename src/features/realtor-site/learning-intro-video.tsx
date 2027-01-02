"use client";

const VIDEO = "https://rezide.s3.ap-south-1.amazonaws.com/project/rezide%20app%20video%20final%20with%20subtext.mp4";
type LockableOrientation = ScreenOrientation & { lock?: (orientation: string) => Promise<void> };

/** The Learning Center's film. Plays full screen, turned to landscape on phones that allow it. */
export function LearningIntroVideo() {
  return (
    <video
      controls
      playsInline
      preload="metadata"
      aria-label="Rezide app video"
      src={VIDEO}
      className="aspect-video max-h-[80vh] w-full bg-black"
      onPlay={async (e) => {
        try {
          if (!document.fullscreenElement) await e.currentTarget.requestFullscreen();
          await (screen.orientation as LockableOrientation).lock?.("landscape-primary");
        } catch {
          // Not allowed here: it plays in the page.
        }
      }}
    />
  );
}
