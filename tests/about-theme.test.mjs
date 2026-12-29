import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('illustration is decorative and metadata remains canonical',()=>{
 const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(h,/<svg class="hero-forest"[^>]*aria-hidden="true"[^>]*focusable="false"/);
 assert.match(h,/<link rel="canonical" href="https:\/\/about\.weiweipaigu\.com\/"\s*\/>/);
 assert.match(h,/id="faq"/);
 assert.match(h,/id="contact"/);
 assert.match(h,/<meta name="robots" content="index, follow"\s*\/>/);
});
test('accepted personal introduction, CMS hooks and FAQs survive',()=>{
 const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(h,/還算混得過去，但還是想學有所用。/);
 assert.match(h,/因緣際會下，走進了生態講師的職涯。/);
 assert.doesNotMatch(h,/研究與科普合作/);
 assert.match(h,/ProfilePage/);assert.match(h,/"@type": "Service"/);
 assert.match(h,/data-about-photo="profile_photo"/);
 assert.match(h,/about-cms-preview/);
 assert.equal((h.match(/<article class="service-card"><h3>/g)||[]).length,4);
});

test('shared shell is opt-in and content and operational scripts are unchanged',()=>{
 const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(h, /data-ww-theme-page/);
 assert.match(h, /data-ww-page="about"/);
 assert.match(h, /shared\/brand-v1\.css/);
 assert.match(h, /shared\/brand-v1\.js/);
 assert.doesNotMatch(h, /<script src="\.\/about-theme\.js/);
 const hash=s=>createHash('sha256').update(s).digest('hex');
 assert.equal(hash(h.match(/<header class="hero">[\s\S]*?(?=<footer)/)[0]),'136deedc1d170f4b02b1249b937cfb3592309fe1d0df72faa94ebee3efc7e439');
 assert.equal(hash([...h.matchAll(/<script(?: [^>]*?)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.trim()).join('\n')),'12ca7e15c51d1cf6fa557c7e56ca4c1f23c655997205be8a3beaa96cda0adb14');
});
