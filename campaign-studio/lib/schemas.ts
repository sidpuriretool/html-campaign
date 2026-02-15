export const campaignOutputSchema = {
  type: "object" as const,
  properties: {
    emails: {
      type: "array" as const,
      items: {
        type: "object" as const,
        properties: {
          type: {
            type: "string" as const,
            enum: ["launch", "promo", "abandoned_cart"]
          },
          subject_line: { type: "string" as const },
          preview_text: { type: "string" as const },
          html: { type: "string" as const },
          audience: { type: "string" as const },
          send_timing: { type: "string" as const }
        },
        required: ["type", "subject_line", "preview_text", "html", "audience", "send_timing"],
        additionalProperties: false,
      },
      minItems: 3,
      maxItems: 3,
    },
    campaign_brief: { type: "string" as const }
  },
  required: ["emails", "campaign_brief"],
  additionalProperties: false,
};
