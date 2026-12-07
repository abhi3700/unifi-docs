import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { ApiDetails, ApiEndpointInfo, ApiExamples, inlineCode } from './api.jsx'
import { home, pages, redirects } from './content.js'
import { Dialogs, Footer, Header, Landing, Pager, Sidebar } from './layout.jsx'
import { Icon, mdxComponents } from './ui.jsx'

export { pages, redirects }

function normalized(value) {
  return value.replace(/\s+/g, ' ').trim()
}

const rendered = new Map()
function articleFor(page) {
  if (!rendered.has(page.path)) {
    const intro = page.endpoint ? renderToStaticMarkup(<ApiEndpointInfo endpoint={page.endpoint} />) : ''
    const markup = renderToStaticMarkup(page.endpoint
      ? <ApiDetails endpoint={page.endpoint} />
      : <page.document components={mdxComponents} />)
    const $ = load(intro + markup, {}, false)
    $('.mobile-column-label').remove()
    $('p, li, h2, h3, h4, div.card-body, td, th, pre').append(' ')
    const targeted = $('h2[id], h3[id]')
    const headings = targeted.toArray().map((node) => ({
      id: node.attribs.id,
      level: node.name,
      title: normalized($(node).text()),
      text: normalized($(node).nextUntil('h2, h3').text()),
    })).filter((heading) => heading.title)
    const text = normalized($.root().text()).slice(0, 2300)
    rendered.set(page.path, { intro, markup, headings, text })
  }
  return rendered.get(page.path)
}

let search
export function searchIndex() {
  search ??= JSON.stringify(Array.from(pages.values()).flatMap((page) => {
    const { headings, text } = articleFor(page)
    const record = {
      id: page.path, title: page.title, section: page.section,
      description: page.description ?? '',
      body: page.endpoint ? `${page.endpoint.method} ${page.endpoint.route} ${text}` : text,
    }
    return [record, ...headings.map((heading) => ({
      ...record,
      id: `${page.path}#${heading.id}`,
      heading: heading.title,
      description: heading.text.slice(0, 155) || record.description,
      body: heading.text,
    }))]
  }))
  return search
}

function Contents({ headings }) {
  return <aside className="on-this-page">
    <nav aria-label="On this page">
      <p><Icon name="list" size={16} /> On this page</p>
      <ul>{headings.map(({ id, level, title }) => <li key={id} className={level}>
        <a href={`#${id}`}>{title}</a>
      </li>)}</ul>
    </nav>
  </aside>
}

function DocHeading({ page }) {
  return <div className="article-header">
    <div className="breadcrumb"><a href="/">Docs</a><Icon name="chevron" size={13} />{page.section}</div>
    <h1>{page.title}</h1>
    {page.description && <p>{page.endpoint ? inlineCode(page.endpoint.description) : page.description}</p>}
  </div>
}

function Site({ page }) {
  const current = page ?? home
  const isHome = page === home
  const article = page && articleFor(page)
  return <>
    <a className="skip-link" href="#content">Skip to content</a>
    <Header activeSection={current.section} />
    <div className="pull-refresh" data-pull-refresh="" aria-hidden="true"><Icon name="refresh" size={20} /></div>
    <div className="site-layout shell">
      <aside className="desktop-sidebar"><Sidebar page={current} /></aside>
      <main id="content" className={isHome ? 'home-content' : 'main-content'}>
        {isHome && <>
          <Landing />
          <div className="landing-article prose" dangerouslySetInnerHTML={{ __html: article.markup }} />
        </>}
        {page?.endpoint && <article className="article-layout api-layout" data-playground-endpoint={page.endpoint['x-playground-id']}>
          <div className="api-intro">
            <DocHeading page={page} />
            <div className="prose" dangerouslySetInnerHTML={{ __html: article.intro }} />
          </div>
          <div className="api-examples-column">
            <ApiExamples endpoint={page.endpoint} />
          </div>
          <div className="prose api-details" dangerouslySetInnerHTML={{ __html: article.markup }} />
          <Pager page={page} />
        </article>}
        {page && !isHome && !page.endpoint && <div className="article-layout">
          <article>
            <DocHeading page={page} />
            <div className="prose" dangerouslySetInnerHTML={{ __html: article.markup }} />
            <Pager page={page} />
          </article>
          {article.headings.length > 1 && <Contents headings={article.headings} />}
        </div>}
        {!page && <div className="missing-page">
          <h1>Page not found</h1>
          <p>Try searching the docs or return to the overview.</p>
          <a href="/">Back to docs <Icon name="arrow" size={17} /></a>
        </div>}
        <Footer />
      </main>
    </div>
    <Dialogs page={current} />
  </>
}

function PageMeta({ page }) {
  const title = page === home ? page.title : `${page?.title ?? 'Page not found'} · UniFi Docs`
  return <>
    <title>{title}</title>
    {page?.description && <meta name="description" content={page.description} />}
    <meta property="og:title" content={title} />
    {page?.description && <meta property="og:description" content={page.description} />}
  </>
}

export function renderDocument(template, page) {
  return template.replace(/<link rel="stylesheet"[^>]*>/, (link) =>
    link.replace('<link', '<link id="docs-styles" media="print"') + `\n<noscript>${link}</noscript>`)
    .replace('<!--head-->', () => renderToStaticMarkup(<PageMeta page={page} />))
    .replace('<!--body-->', () => renderToStaticMarkup(<Site page={page} />))
}
