import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { requireSitePreview } from "@/lib/preview";

export async function Placeholder({ title }: { title: string }) {
  await requireSitePreview();

  return (
    <Section tone="stone" className="preview-intro">
      <Container>
        <SectionHeading as="h1" size="page">{title}</SectionHeading>
        <p>This page is available for navigation review.</p>
      </Container>
    </Section>
  );
}
