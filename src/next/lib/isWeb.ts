/** Whether an address that came with a text is one of a page on the web, which a link may lead to. */
export const isWeb = (address: string | null | undefined): address is string =>
  /^https?:\/\//i.test(address ?? '')
