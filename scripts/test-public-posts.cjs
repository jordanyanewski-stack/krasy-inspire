/* eslint-disable @typescript-eslint/no-require-imports -- isolated CommonJS loader tests the real TypeScript query module without a database */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");
const { PgDialect } = require("drizzle-orm/pg-core");
const { pgTable, text, boolean, timestamp } = require("drizzle-orm/pg-core");
const posts=pgTable("posts",{slug:text("slug"),published:boolean("published"),date:timestamp("date")});
const compile=(file,stubs)=>{const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const mod=new Module(`${__filename}-${file}`,module);mod.filename=__filename;mod.paths=module.paths;mod.require=(name)=>name in stubs?stubs[name]:require(name);mod._compile(code,mod.filename);return mod.exports};
const loadPosts=(retired)=>{const conditions=[];let queries=0;const chain={select(){queries++;return this},from(){return this},where(condition){conditions.push(condition);return this},orderBy(){return Promise.resolve([])},then(resolve){return Promise.resolve([]).then(resolve)}};return{conditions,queries:()=>queries,mod:compile("src/lib/posts.ts",{"@/db":{getDb:()=>chain},"@/db/schema":{posts},"@/lib/journal-status":{JOURNAL_RETIRED:retired}})}};
(async()=>{
 // Journal in use: public SQL stays limited to published posts and the admin list keeps drafts.
 const active=loadPosts(false);
 await active.mod.getPublishedPosts();
 await assert.rejects(()=>active.mod.getPublishedPost("draft-slug"));
 const dialect=new PgDialect();
 const list=dialect.sqlToQuery(active.conditions[0]),detail=dialect.sqlToQuery(active.conditions[1]);
 assert.match(list.sql,/published/);assert.deepEqual(list.params,[true]);
 assert.match(detail.sql,/slug.*and.*published/);assert.deepEqual(detail.params,["draft-slug",true]);
 const before=active.conditions.length;await active.mod.getAllPosts();assert.equal(active.conditions.length,before,"admin list must retain drafts");
 // Journal retired: public reads never reach the database, and the database refuses to connect.
 const retired=loadPosts(true);
 assert.deepEqual(await retired.mod.getPublishedPosts(),[]);
 await assert.rejects(()=>retired.mod.getPublishedPost("any-slug"));
 assert.equal(retired.queries(),0,"a retired journal must not query the database");
 let connections=0;
 const db=compile("src/db/index.ts",{"@neondatabase/serverless":{neon:()=>{connections++;return()=>{}}},"drizzle-orm/neon-http":{drizzle:()=>({})},"./schema":{},"@/lib/journal-status":{JOURNAL_RETIRED:true}});
 assert.throws(()=>db.getDb(),/retired/);assert.equal(connections,0);
 // Every admin journal API handler refuses while retired.
 for(const file of ["src/app/api/admin/posts/route.ts","src/app/api/admin/posts/[slug]/route.ts","src/app/api/admin/categories/route.ts"]){
  const source=fs.readFileSync(file,"utf8");
  const handlers=(source.match(/export async function (GET|POST|PUT|DELETE)\b/g)||[]).length;
  assert.ok(handlers>0);assert.equal((source.match(/JOURNAL_RETIRED_MESSAGE \}, \{ status: 503 \}/g)||[]).length,handlers,`${file}: every handler must refuse while the journal is retired`);
 }
 for(const file of ["src/app/page.tsx","src/app/journal/page.tsx"])assert.match(fs.readFileSync(file,"utf8"),/getPublishedPosts\(\)/);
 assert.match(fs.readFileSync("src/app/journal/[slug]/page.tsx","utf8"),/getPublishedPost\(slug\)/);
 assert.doesNotMatch(fs.readFileSync("src/app/journal/page.tsx","utf8"),/content\/posts/,"visitors must not see the developer hint");
 console.log("Public list/detail SQL requires published=true; draft lookup is rejected; admin list retains drafts. Retired: no public queries, no database connection, admin journal APIs refuse. No database used.");
})().catch(error=>{console.error(error);process.exitCode=1});
