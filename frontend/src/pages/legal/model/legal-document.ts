export type LegalSection = {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
};

export type LegalDocumentData = {
  readonly title: string;
  readonly updatedAt: string;
  readonly crossLinkPrompt: string;
  readonly crossLinkLabel: string;
  readonly crossLinkTo: string;
  readonly sections: readonly LegalSection[];
};
