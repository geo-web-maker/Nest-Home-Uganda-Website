/** Shared English labels for public pages and reusable controls. */
export const commonEn = {
  nav: {
    home: 'Home',
    services: 'Services',
    about: 'About',
    howItWorks: 'How it works',
    careers: 'Careers',
    staffLogin: 'Staff login',
    contact: 'Contact',
    team: 'Our team',
    areas: 'Areas we serve',
    faq: 'FAQ and care tips',
    privacy: 'Privacy and terms',
  },
  theme: { label: 'Theme', light: 'Light', dark: 'Dark' },
  actions: {
    call: 'Call',
    callNow: 'Call now',
    whatsapp: 'WhatsApp',
    menu: 'Menu',
    retry: 'Try again',
    book: 'Book a home visit',
    contact: 'Contact us',
  },
  a11y: {
    skipToContent: 'Skip to content',
  },
  notFound: {
    title: 'Page not found',
    body: 'The page you were looking for has moved or does not exist. Check the address, or head back to the home page.',
    home: 'Home',
    contact: 'Contact',
  },
  error: {
    title: 'Something went wrong',
    body: 'This page could not be shown. Please try again, or go back to the home page.',
    forbiddenTitle: 'You cannot open this page',
    forbiddenBody: 'You do not have access to this page. If you think you should, please contact us.',
    serverTitle: 'We are having a problem on our side',
    serverBody: 'Our service is not responding properly right now. Please try again in a few minutes.',
    reload: 'Try again',
    home: 'Back to home',
    reference: 'Reference',
  },
};

export type CommonCopy = typeof commonEn;

// Additional labels for the Thread redesign; existing keys remain unchanged.
Object.assign(commonEn, {
  a11y: { ...commonEn.a11y, quickLinks: 'Helpful pages', seasonGreeting: 'Seasonal greeting', seasonDismiss: 'Dismiss greeting' },
});
