import { z } from 'zod';

/**
 * Safe schema-driven CMS section types.
 * Never allows arbitrary HTML/JS execution from page builder configs.
 */
export const SECTION_TYPES = [
  'announcement_bar',
  'promo_banner',
  'hero_slider',
  'featured_categories',
  'product_collection',
  'flash_sale',
  'popular_brands',
  'product_bundles',
  'frequently_bought_together',
  'testimonials',
  'video_showcase',
  'blog_highlights',
  'newsletter',
  'trust_badges',
  'rich_editorial',
  'faq_block',
  'custom_grid',
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

export const SectionConfigSchema = z.object({
  id: z.string().min(1),
  type: z.enum(SECTION_TYPES),
  title: z.string().max(180).optional().default(''),
  subtitle: z.string().max(400).optional().default(''),
  isVisible: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  backgroundColor: z.string().max(40).optional().default('#ffffff'),
  textColor: z.string().max(40).optional().default('#0f172a'),
  paddingY: z.enum(['sm', 'md', 'lg', 'xl']).optional().default('lg'),
  scheduledStartAt: z.string().datetime().nullable().optional(),
  scheduledEndAt: z.string().datetime().nullable().optional(),
  settings: z.record(z.unknown()).default({}),
});

export type SectionConfig = z.infer<typeof SectionConfigSchema>;

export const ThemeTokensSchema = z.object({
  brandName: z.string().min(1).max(80).default('Tisuka'),
  logoUrl: z.string().default('/images/tisuka-logo.png'),
  primaryColor: z.string().default('#0f172a'),
  accentColor: z.string().default('#b45309'),
  backgroundColor: z.string().default('#fafaf9'),
  surfaceColor: z.string().default('#ffffff'),
  textColor: z.string().default('#0f172a'),
  mutedTextColor: z.string().default('#475569'),
  headingFont: z.string().default('Playfair Display, Georgia, serif'),
  bodyFont: z.string().default('Plus Jakarta Sans, Inter, system-ui, sans-serif'),
  borderRadius: z.enum(['none', 'sm', 'md', 'lg', 'full']).default('md'),
  buttonStyle: z.enum(['solid', 'outline', 'pill']).default('solid'),
  productCardStyle: z.enum(['minimal', 'elevated', 'bordered']).default('elevated'),
  imageRatio: z.enum(['1:1', '4:5', '3:4']).default('4:5'),
  headerSticky: z.boolean().default(true),
  animationsEnabled: z.boolean().default(true),
});

export type ThemeTokens = z.infer<typeof ThemeTokensSchema>;
