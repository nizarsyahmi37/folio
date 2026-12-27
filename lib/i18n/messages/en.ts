/**
 * The interface text, in English. Every other language falls back to these
 * strings for anything it leaves out. `{name}` is filled in; an object
 * picks a plural form by `{count}` (`one`, `other`, and for some languages
 * `zero`, `two`, `few`, `many`).
 */
export const en = {
  // Page frame
  skipToContent: "Skip to main content",
  newTab: "(opens in a new tab)",
  docsTitle: "Knowledge",
  siteHeader: "Site",
  openNavigation: "Open navigation",
  sections: "Sections",
  documentation: "Documentation",
  expandSection: "Expand {title} section",
  collapseSection: "Collapse {title} section",
  breadcrumb: "Breadcrumb",
  onThisPage: "On this page",
  previous: "Previous",
  next: "Next",
  pageNavigation: "Page navigation",
  lastUpdated: "Last updated",
  editPage: "Edit this page on GitHub",
  notTranslated: "This page is not available in {language} yet, so it is shown in {original}.",
  language: "Language",
  chooseLanguage: "Choose a language",
  close: "Close",
  announcement: "Announcement",
  dismissAnnouncement: "Dismiss announcement",
  advertisement: "Advertisement",
  sponsored: "Sponsored",

  // Color theme
  chooseTheme: "Choose color theme",
  themeLight: "Light",
  themeDark: "Dark",
  themeSystem: "System",

  // Search
  search: "Search",
  searchDocs: "Search documentation",
  searchPlaceholder: "Search documentation…",
  closeSearch: "Close search",
  recent: "Recent",
  searchResults: "Search results",
  recentSearches: "Recent searches",
  noResults: "No results",
  noResultsFor: "No results for “{query}”",
  resultCount: { one: "{count} result", other: "{count} results" },
  pageCount: { one: "{count} page", other: "{count} pages" },
  resultsOnPages: "{results} on {pages}",
  searchUnavailable: "Search is unavailable. Try again.",
  searchOffline: "Search is unavailable. Check your connection and try again.",
  searchHint: "Type to search every page and heading.",
  keyMove: "to move",
  keyOpen: "to open",
  keyClose: "to close",

  // Code and images
  copyCode: "Copy code",
  copied: "Copied",
  copiedToClipboard: "Copied to clipboard",
  codeLanguage: "Language:",
  codeExamples: "Code examples",
  enlargeImage: "Enlarge image",
  enlargeImageOf: "Enlarge image: {alt}",
  image: "Image",
  closeImage: "Close image",
  transcript: "Transcript",

  // Callouts
  calloutInfo: "Note",
  calloutTip: "Tip",
  calloutImportant: "Important",
  calloutWarning: "Warning",
  calloutDanger: "Caution",

  // Type tables
  typeProp: "Prop",
  typeType: "Type",
  typeDefault: "Default",
  required: "(required)",
  deprecated: "(deprecated)",
  none: "none",

  // Page actions
  copyMarkdown: "Copy Markdown",
  copiedMarkdown: "Page copied as Markdown",
  copyFailed: "Could not copy the page",
  openIn: "Open in",
  openInChat: "Open in a chat app",
  viewMarkdown: "View as Markdown",
  openInApp: "Open in {app}",

  // Feedback
  feedbackQuestion: "Was this page helpful?",
  yes: "Yes",
  no: "No",
  feedbackGood: "What worked well? (optional)",
  feedbackBad: "What was missing or unclear? (optional)",
  sendFeedback: "Send feedback",
  sending: "Sending…",
  feedbackThanks: "Thanks for your feedback.",
  feedbackFailed: "Feedback could not be sent. Try again later.",

  // Ask AI
  askAi: "Ask AI",
  askAiDescription: "Questions about these docs, answered from their pages.",
  loading: "Loading…",
  askIntro: "Ask a question about these docs. Answers are written from the pages that search finds for it.",
  conversation: "Conversation",
  you: "You:",
  answer: "Answer:",
  lookingThrough: "Looking through the docs…",
  searchedSections: { one: "Searched {count} section", other: "Searched {count} sections" },
  yourQuestion: "Your question",
  askPlaceholder: "Ask a question…",
  newChat: "New chat",
  stop: "Stop",
  ask: "Ask",
  askDisclaimer: "Answers are written by AI and can be wrong. Check the linked pages.",
  askFailed: "Ask AI could not answer. Try again later.",
  connectionLost: "The connection was lost. Try again.",

  // Page not found
  notFoundTitle: "Page not found",
  notFoundText: "This page does not exist or may have moved. Try the knowledge base or return home.",
  knowledgeBase: "Knowledge base",
  home: "Home",
};
