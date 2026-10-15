// A message being written: what the compose window opens with.
export type ComposeDraft = {
  to: string;
  cc: string;
  subject: string;
  text: string;
  inReplyTo: string | null;
  attachments: { blobId: string; name: string; type: string; size: number }[];
};

export const EMPTY_DRAFT: ComposeDraft = {
  to: "",
  cc: "",
  subject: "",
  text: "",
  inReplyTo: null,
  attachments: [],
};
