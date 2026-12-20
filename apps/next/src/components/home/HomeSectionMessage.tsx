interface HomeSectionMessageProps {
  title: string;
  description: string;
}

/** Shown in place of a home section's content when it is empty or failed. */
export function HomeSectionMessage({
  title,
  description,
}: HomeSectionMessageProps) {
  return (
    <div className="mx-5 bg-muted p-8 md:mx-8 md:p-12">
      <p className="text-xl font-light tracking-tight text-foreground">
        {title}
      </p>
      <p className="mt-3 max-w-2xl text-body text-muted-foreground">
        {description}
      </p>
    </div>
  );
}
