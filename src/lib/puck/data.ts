import type {
  CmsBlock,
  CmsBlockType,
  PuckNode,
  PuckPageData,
} from '../types.ts';

export function emptyPuckData(): PuckPageData {
  return { root: { props: {} }, content: [] };
}

/** Builds one Puck content node with a stable id. */
export function puckNode(
  type: string,
  props: Record<string, unknown>,
  id: string,
): PuckNode {
  return { type, props: { ...props, id } };
}

export function isPuckData(value: unknown): value is PuckPageData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<PuckPageData>;
  return Array.isArray(candidate.content);
}

export function countPuckBlocks(data: PuckPageData): number {
  return data.content.length;
}

const LEGACY_TYPE_MAP: Record<CmsBlockType, string> = {
  hero: 'Hero',
  feature_grid: 'FeatureGrid',
  split_story: 'SplitStory',
  pricing_showcase: 'PricingShowcase',
  testimonials: 'Testimonials',
  faq_list: 'FaqList',
  cta_banner: 'CtaBanner',
  legal_prose: 'LegalProse',
};

function legacyItems(
  items: CmsBlock['items'],
  withMeta: boolean,
): Array<Record<string, string>> {
  return (items ?? []).map((item) => ({
    title: item.title ?? '',
    description: item.description ?? '',
    ...(withMeta ? { meta: item.meta ?? '' } : {}),
  }));
}

function legacyBlockToNode(block: CmsBlock): PuckNode | null {
  const type = LEGACY_TYPE_MAP[block.type];
  if (!type) return null;
  const id = block.id || `${block.type}-${Math.random().toString(36).slice(2, 8)}`;

  switch (block.type) {
    case 'hero':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          ctaLabel: block.ctaLabel ?? '',
          ctaHref: block.ctaHref ?? '/booking',
          imageUrl: block.imageUrl ?? '',
          imageAlt: '',
        },
        id,
      );
    case 'feature_grid':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          items: legacyItems(block.items, true),
        },
        id,
      );
    case 'split_story':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          body: block.body ?? '',
          ctaLabel: block.ctaLabel ?? '',
          ctaHref: block.ctaHref ?? '/booking',
          imageUrl: block.imageUrl ?? '',
          imageAlt: '',
          imageSide: 'left',
        },
        id,
      );
    case 'pricing_showcase':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          ctaLabel: block.ctaLabel ?? '',
          ctaHref: block.ctaHref ?? '/pricing',
        },
        id,
      );
    case 'testimonials':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          items: legacyItems(block.items, true),
        },
        id,
      );
    case 'faq_list':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          items: legacyItems(block.items, false),
        },
        id,
      );
    case 'cta_banner':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          ctaLabel: block.ctaLabel ?? '',
          ctaHref: block.ctaHref ?? '/booking',
        },
        id,
      );
    case 'legal_prose':
      return puckNode(
        type,
        {
          heading: block.heading ?? '',
          subheading: block.subheading ?? '',
          body: block.body ?? '',
        },
        id,
      );
    default:
      return null;
  }
}

/**
 * Normalizes whatever is stored in cms_pages.blocks into Puck data.
 * Pages saved before the Puck switch used a plain block array; those are
 * converted on read so no data is lost.
 */
export function toPuckData(value: unknown): PuckPageData {
  if (isPuckData(value)) {
    return {
      root: value.root ?? { props: {} },
      content: value.content,
      ...(value.zones ? { zones: value.zones } : {}),
    };
  }
  if (!Array.isArray(value)) return emptyPuckData();

  const content = (value as CmsBlock[])
    .map(legacyBlockToNode)
    .filter((node): node is PuckNode => node !== null);

  return { root: { props: {} }, content };
}
