// Reimu's built-in update switch is global. Show it only for articles that
// have been edited since their initial commit, regardless of checkout mtime.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function repository() {
  // Hexo Studio renders a private copy with node_modules linked to this site.
  const here = hexo.base_dir;
  if (fs.existsSync(path.join(here, '.git'))) return here;
  const modules = path.join(here, 'node_modules');
  if (!fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) return;
  const original = path.dirname(fs.realpathSync(modules));
  if (fs.existsSync(path.join(original, '.git')) &&
      fs.existsSync(path.join(original, 'scripts', 'post-revisions.js'))) return original;
}

const root = repository();
const git = (...args) => execFileSync('git', ['--literal-pathspecs', ...args], {
  cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
}).trim();
const revisions = new Map();
let head;

// Use the existing Reimu partials so the date follows the theme's icons,
// layout and animations. Do not change the installed npm package.
function adaptView(name, original, updated) {
  const view = hexo.theme.getView(name);
  const template = view.data._content.replace(/\r\n/g, '\n');
  if (template.includes('has_post_revision(post)')) return;
  if (!template.includes('theme.show_update_time') || !template.includes(original)) {
    throw new Error('Reimu date layout changed: ' + name);
  }
  hexo.theme.setView(name, template
    .replace('theme.show_update_time', 'has_post_revision(post)')
    .replace('itemprop="datePublished">', 'itemprop="datePublished"><% if (has_post_revision(post)) { %>发布于 <% } %>')
    .replace(original, updated));
}

hexo.extend.helper.register('has_post_revision', post =>
  post.published && Boolean(revisions.get(post.source)?.edited));

hexo.extend.filter.register('before_generate', async () => {
  adaptView('_partial/post/date.ejs',
    'itemprop="dateModified"><%= date(post.updated, date_format) %>',
    'itemprop="dateModified">修改于 <%= date(post.updated, "YYYY-MM-DD HH:mm") %>');
  adaptView('_partial/post.ejs',
    '<%- date(post.updated, "YYYY-MM-DD") %>',
    '<time datetime="<%= date_xml(post.updated) %>" title="<%= date(post.updated, "YYYY-MM-DD HH:mm") %>">修改于 <%= date(post.updated, "YYYY-MM-DD") %></time>');

  if (!root) return;
  const current = git('rev-parse', '--verify', 'HEAD');
  if (head !== current) {
    head = current;
    revisions.clear();
  }
  for (const post of hexo.locals.get('posts').toArray()) {
    if (!post.published || !post.source.startsWith('_posts/')) continue;
    if (!revisions.has(post.source)) {
      const times = git('log', '--follow', '--format=%ct', head, '--',
        'source/' + post.source).split('\n').filter(Boolean).map(t => Number(t) * 1000);
      revisions.set(post.source, {
        first: times.at(-1),
        edited: times.length > 1 ? times[0] : null,
      });
    }
    const { first, edited } = revisions.get(post.source);
    // Studio's draft scaffold omits date. A new checkout must not change
    // the publication date or permalink of an undated article.
    const front = post.raw.slice(0, post.raw.length - post._content.length);
    const published = first && !/^date:[ \t]*\S/m.test(front) ? first : post.date.valueOf();
    const updated = edited ?? published;
    if (post.date.valueOf() !== published || post.updated?.valueOf() !== updated) {
      const at = ms => post.date.clone().add(ms - post.date.valueOf(), 'ms');
      post.updated = at(updated);
      post.date = at(published);
      await post.save();
    }
  }
  hexo.locals.invalidate();
}, 5);
