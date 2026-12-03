import './AppNavigationControl.css';

export interface NavigationLink {
  key: string;
  label: string;
  href: string;
}

interface BookmarkSaveStateMessage {
  type: 'gpxworldmap-bookmarks-save-state';
  state: 'saving' | 'saved' | 'failed';
}

function isBookmarkSaveStateMessage(value: unknown): value is BookmarkSaveStateMessage {
  return typeof value === 'object'
    && value !== null
    && 'type' in value
    && value.type === 'gpxworldmap-bookmarks-save-state'
    && 'state' in value
    && (value.state === 'saving' || value.state === 'saved' || value.state === 'failed');
}

/** Top-level nav bar that loads each page into the shared content iframe. */
export function createAppNavigation(
  navigation: HTMLElement,
  pageFrame: HTMLIFrameElement,
  links: NavigationLink[],
  initialPage: string,
): void {
  let bookmarkSavePending = false;
  let queuedNavigation: NavigationLink | undefined;
  const anchors = links.map(link => {
    const anchor = document.createElement('a');
    anchor.className = 'nav-link';
    anchor.href = link.href;
    anchor.textContent = link.label;
    anchor.addEventListener('click', event => {
      event.preventDefault();
      if (bookmarkSavePending) {
        queuedNavigation = link;
        return;
      }
      showPage(link);
    });
    return anchor;
  });
  navigation.append(...anchors);

  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.origin !== window.location.origin || event.source !== pageFrame.contentWindow
      || !isBookmarkSaveStateMessage(event.data)) return;

    if (event.data.state === 'saving') {
      bookmarkSavePending = true;
      return;
    }

    bookmarkSavePending = false;
    const destination = queuedNavigation;
    queuedNavigation = undefined;
    if (event.data.state === 'saved' && destination) showPage(destination);
  });

  function showPage(link: NavigationLink): void {
    links.forEach((candidate, i) => {
      const active = candidate.key === link.key;
      anchors[i].classList.toggle('active', active);
      if (active) anchors[i].setAttribute('aria-current', 'page');
      else anchors[i].removeAttribute('aria-current');
    });
    pageFrame.title = link.label;
    pageFrame.src = link.href;
  }

  const initial = links.find(link => link.key === initialPage) ?? links[0];
  if (initial) showPage(initial);
}
