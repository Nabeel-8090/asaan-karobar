export type PostStatus = 'pending' | 'approved' | 'rejected' | 'published';

export interface SelectedProduct {
  product_id: string;
  product_name: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  image_url: string;
  total_sales: number;
  units_sold: number;
  order_count: number;
  average_rating: number;
  review_count: number;
  positive_review_pct: number;
  performance_score: number;
}

export interface MarketingPost {
  id: string;
  cycle_id: string;
  cycle_hash: string;
  product_id: string;
  product_name: string;
  product_category: string;
  product_price: number;
  product_currency: string;
  product_image_url: string;
  product_description: string;
  total_sales: number;
  units_sold: number;
  order_count: number;
  average_rating: number;
  review_count: number;
  positive_review_pct: number;
  performance_score: number;
  headline: string;
  caption: string;
  hashtags: string[];
  image_prompt: string;
  llm_model: string;
  status: PostStatus;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_posts: number;
  selected_products_count: number;
  pending_approvals: number;
  approved_posts: number;
  rejected_posts: number;
  published_posts: number;
  latest_generation_date: string | null;
  gemini_configured: boolean;
  gemini_model: string;
  recent_posts: MarketingPost[];
  selected_products: SelectedProduct[];
}

export interface GenerationCycle {
  id: string;
  cycle_hash: string;
  trigger_source: string;
  status: string;
  selected_product_count: number;
  posts_created: number;
  selected_products: SelectedProduct[];
  error_message: string | null;
  created_at: string;
}

export interface TriggerResponse {
  status?: string;
  duplicate?: boolean;
  skipped?: boolean;
  reason?: string;
  postsCreated?: number;
  poolSize?: number;
  batchStart?: number;
  batchEnd?: number;
  error?: string;
}
