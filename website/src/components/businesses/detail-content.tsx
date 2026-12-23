import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { ProductGrid } from "@/components/shop/product-grid";
import { TextLink } from "@/components/ui/actions";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { consumerDetails, industrialDetails, toyDetails } from "@/content/business-details";
import { getCatalogue } from "@/lib/catalogue";
import { cmsImageUnoptimized, safeCmsHref } from "@/lib/cms";
import { DetailList } from "./detail-shell";

export type IndustrialDetailCmsData = {
  introHeading: string;
  intro: string;
  componentsHeading: string;
  fastenersLabel: string;
  fastenersHeading: string;
  fasteners: string;
  bearingsLabel: string;
  bearingsHeading: string;
  bearings: string;
  bearingImage: string;
  bearingImageAlt: string;
  commitmentsHeading: string;
  commitments: { title: string; description: string }[];
};

export type ToysDetailCmsData = {
  introHeading: string;
  intro: string;
  learningHeading: string;
  learning: { title: string; description: string }[];
  distributionHeading: string;
  distribution: string;
  distributionImage: string;
  distributionImageAlt: string;
  distributionCaption: string;
};

export type ConsumerDetailCmsData = {
  introHeading: string;
  intro: string;
  greenbaeLabel: string;
  greenbaeHeading: string;
  greenbae: string;
  greenbaeImage: string;
  greenbaeImageAlt: string;
  associatedHeading: string;
  associated: { title: string; description: string }[];
  productsHeading: string;
  productsCtaLabel: string;
  productsCtaHref: string;
  commitmentHeading: string;
  commitment: string;
};

export const DEFAULT_INDUSTRIAL_DETAIL_CMS: IndustrialDetailCmsData = {
  introHeading: "Our roots in industrial supply",
  intro: industrialDetails.intro,
  componentsHeading: "Fasteners and bearings",
  fastenersLabel: "Stainless steel fasteners",
  fastenersHeading: "Grade 304 fasteners",
  fasteners: industrialDetails.fasteners,
  bearingsLabel: "Industrial bearings",
  bearingsHeading: "Bearing enquiries",
  bearings: industrialDetails.bearings,
  bearingImage: industrialDetails.bearingImage.src,
  bearingImageAlt: industrialDetails.bearingImage.alt,
  commitmentsHeading: "Quality and supply commitments",
  commitments: industrialDetails.commitments.map((c) => ({ ...c })),
};

export const DEFAULT_TOYS_DETAIL_CMS: ToysDetailCmsData = {
  introHeading: "Educational toy distribution",
  intro: toyDetails.intro,
  learningHeading: "Learning through play",
  learning: toyDetails.learning.map((l) => ({ ...l })),
  distributionHeading: "A focus on Indian-made toys",
  distribution: toyDetails.distribution,
  distributionImage: "/businesses/educational-toys.png",
  distributionImageAlt: "An assortment of puzzles, blocks and wooden learning toys",
  distributionCaption: "Examples of educational play products.",
};

export const DEFAULT_CONSUMER_DETAIL_CMS: ConsumerDetailCmsData = {
  introHeading: "Our consumer goods business",
  intro: consumerDetails.intro,
  greenbaeLabel: "Our own brand",
  greenbaeHeading: "Greenbae",
  greenbae: consumerDetails.greenbae,
  greenbaeImage: "/products/greenbae-veggie-vitals-pack.avif",
  greenbaeImageAlt: "Greenbae Veggie Vitals primary product photo",
  associatedHeading: "Associated brands and products",
  associated: consumerDetails.associated.map((a) => ({ ...a })),
  productsHeading: "Our Products",
  productsCtaLabel: "Explore Products",
  productsCtaHref: "/#products",
  commitmentHeading: "Quality and customer commitment",
  commitment: consumerDetails.commitment,
};

export function IndustrialContent({ cms = DEFAULT_INDUSTRIAL_DETAIL_CMS }: { cms?: IndustrialDetailCmsData }) {
  const bearingSrc = safeCmsHref(cms.bearingImage, industrialDetails.bearingImage.src);
  const commitments = Array.isArray(cms.commitments) ? cms.commitments : DEFAULT_INDUSTRIAL_DETAIL_CMS.commitments;
  return (
    <>
      <Section aria-labelledby="industry-intro">
        <Container className="detail-editorial">
          <SectionHeading id="industry-intro">{cms.introHeading}</SectionHeading>
          <p>{cms.intro}</p>
        </Container>
      </Section>
      <Section tone="stone" aria-labelledby="industry-components">
        <Container>
          <SectionHeading id="industry-components">{cms.componentsHeading}</SectionHeading>
          <div className="industry-components">
            <article>
              <p className="detail-label">{cms.fastenersLabel}</p>
              <SectionHeading as="h3" size="subheading">{cms.fastenersHeading}</SectionHeading>
              <p>{cms.fasteners}</p>
            </article>
            <article>
              <div>
                <p className="detail-label">{cms.bearingsLabel}</p>
                <SectionHeading as="h3" size="subheading">{cms.bearingsHeading}</SectionHeading>
                <p>{cms.bearings}</p>
              </div>
              <figure className="detail-bearing">
                <div className="detail-photo">
                  <Image src={bearingSrc} alt={cms.bearingImageAlt} fill sizes="(min-width: 1100px) 200px, 192px" unoptimized={cmsImageUnoptimized(bearingSrc)} />
                </div>
                <figcaption>
                  Illustrative photo by <a href="https://commons.wikimedia.org/wiki/File:Ball_bearing.jpg">Solaris2006</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>
                </figcaption>
              </figure>
            </article>
          </div>
        </Container>
      </Section>
      <Section aria-labelledby="industry-commitments">
        <Container className="detail-editorial">
          <SectionHeading id="industry-commitments">{cms.commitmentsHeading}</SectionHeading>
          <DetailList entries={commitments} />
        </Container>
      </Section>
    </>
  );
}

export function ToysContent({ cms = DEFAULT_TOYS_DETAIL_CMS }: { cms?: ToysDetailCmsData }) {
  const distSrc = safeCmsHref(cms.distributionImage, "/businesses/educational-toys.png");
  const learning = Array.isArray(cms.learning) ? cms.learning : DEFAULT_TOYS_DETAIL_CMS.learning;
  return (
    <>
      <Section aria-labelledby="toys-intro">
        <Container className="detail-editorial">
          <SectionHeading id="toys-intro">{cms.introHeading}</SectionHeading>
          <p>{cms.intro}</p>
        </Container>
      </Section>
      <Section tone="stone" aria-labelledby="toys-learning">
        <Container>
          <SectionHeading id="toys-learning">{cms.learningHeading}</SectionHeading>
          <div className="toy-learning"><DetailList entries={learning} /></div>
        </Container>
      </Section>
      <Section aria-labelledby="toys-distribution">
        <Container className="detail-split">
          <figure>
            <div className="detail-photo detail-feature-photo">
              <Image src={distSrc} alt={cms.distributionImageAlt} fill sizes="(min-width: 1440px) 590px, (min-width: 768px) 45vw, 92vw" unoptimized={cmsImageUnoptimized(distSrc)} />
            </div>
            <figcaption>{cms.distributionCaption}</figcaption>
          </figure>
          <div>
            <SectionHeading id="toys-distribution">{cms.distributionHeading}</SectionHeading>
            <p>{cms.distribution}</p>
          </div>
        </Container>
      </Section>
    </>
  );
}

export async function ConsumerContent({ cms = DEFAULT_CONSUMER_DETAIL_CMS }: { cms?: ConsumerDetailCmsData }) {
  const catalogue = await getCatalogue();
  const consumerProducts = catalogue.available
    ? { ...catalogue, products: catalogue.products.filter((product) => product.categories.some((category) => category.slug === "fmcg")) }
    : catalogue;
  const configuredImage = safeCmsHref(cms.greenbaeImage, "/products/greenbae-veggie-vitals-pack.avif");
  const gbSrc = configuredImage === "/products/greenbae-veggie-vitals.png"
    ? "/products/greenbae-veggie-vitals-pack.avif"
    : configuredImage;
  const associated = Array.isArray(cms.associated) ? cms.associated : DEFAULT_CONSUMER_DETAIL_CMS.associated;
  return (
    <>
      <Section aria-labelledby="consumer-intro">
        <Container className="detail-editorial">
          <SectionHeading id="consumer-intro">{cms.introHeading}</SectionHeading>
          <p>{cms.intro}</p>
        </Container>
      </Section>
      <Section tone="stone" aria-labelledby="consumer-greenbae">
        <Container className="detail-split consumer-brand">
          <div>
            <p className="detail-label">{cms.greenbaeLabel}</p>
            <SectionHeading id="consumer-greenbae">{cms.greenbaeHeading}</SectionHeading>
            <p>{cms.greenbae}</p>
          </div>
          <div className="detail-photo detail-brand-photo">
            <Image src={gbSrc} alt={gbSrc === "/products/greenbae-veggie-vitals-pack.avif" ? "Greenbae Veggie Vitals primary product photo" : cms.greenbaeImageAlt} fill sizes="(min-width: 1440px) 530px, (min-width: 768px) 42vw, 92vw" unoptimized={cmsImageUnoptimized(gbSrc)} />
          </div>
        </Container>
      </Section>
      <Section aria-labelledby="consumer-associated">
        <Container className="detail-editorial">
          <SectionHeading id="consumer-associated">{cms.associatedHeading}</SectionHeading>
          <DetailList entries={associated} />
        </Container>
      </Section>
      <Section tone="stone" id="products" aria-labelledby="consumer-products">
        <Container>
          <div className="detail-section-action">
            <SectionHeading id="consumer-products">{cms.productsHeading}</SectionHeading>
            <TextLink href={safeCmsHref(cms.productsCtaHref, "/#products")} className="detail-button">
              {cms.productsCtaLabel} <ArrowRight size={17} aria-hidden />
            </TextLink>
          </div>
          <ProductGrid catalogue={consumerProducts} className="detail-product-grid" />
        </Container>
      </Section>
      <Section aria-labelledby="consumer-commitment">
        <Container className="detail-editorial">
          <SectionHeading id="consumer-commitment">{cms.commitmentHeading}</SectionHeading>
          <p>{cms.commitment}</p>
        </Container>
      </Section>
    </>
  );
}
