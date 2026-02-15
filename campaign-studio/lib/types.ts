export type User = {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
};

export type ProductInput = {
  productUrl: string;
};

export type Email = {
  type: "launch" | "promo" | "abandoned_cart";
  subject_line: string;
  preview_text: string;
  html: string;
  audience: string;
  send_timing: string;
};

export type CampaignOutput = {
  emails: Email[];
  campaign_brief: string;
};

export type Campaign = {
  id: string;
  user_id: string;
  thread_id: string | null;
  product_input: ProductInput;
  campaign_output: CampaignOutput | null;
  created_at: string;
  updated_at: string;
};
