/* eslint-disable @typescript-eslint/no-require-imports -- isolated CommonJS loader tests the real TypeScript query module without a database */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");
const { PgDialect } = require("drizzle-orm/pg-core");
const { pgTable, text, boolean, timestamp } = require("drizzle-orm/pg-core");
const posts=pgTable("posts",{slug:text("slug"),published:boolean("published"),date:timestamp("date")});
const publishedRow={slug:"published-slug",title:"Published",date:"2026-04-15",excerpt:null,category:"spirituality",coverColor:null,coverImage:null,content:"Body",published:true};
const conditions=[];let queries=0;
const chain={select(){queries++;return this},from(){return this},where(condition){conditions.push(condition);return this},orderBy(){return Promise.resolve([publishedRow])},then(resolve){return Promise.resolve([publishedRow]).then(resolve)}};
// Stand-in for next/cache: records the cache configuration and calls straight through.
const cacheConfigs=[],revalidatedTags=[];
const nextCache={unstable_cache(fn,keyParts,options){cacheConfigs.push({keyParts,options});return(...args)=>fn(...args)},revalidateTag(tag,profile){revalidatedTags.push({tag,profile})}};
const code=ts.transpileModule(fs.readFileSync("src/lib/posts.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod=new Module(__filename+"-posts",module);mod.filename=__filename;mod.paths=module.paths;
mod.require=(name)=>name==="@/db"?{getDb:()=>chain}:name==="@/db/schema"?{posts}:name==="next/cache"?nextCache:require(name);
mod._compile(code,mod.filename);
(async()=>{
 const list=await mod.exports.getPublishedPosts();
 assert.equal(list.length,1);assert.equal(list[0].slug,"published-slug");assert.equal("content" in list[0],false,"list pages must not carry post bodies");
 const post=await mod.exports.getPublishedPost("published-slug");
 assert.equal(post.content,"Body");assert.equal(post.title,"Published");
 await assert.rejects(()=>mod.exports.getPublishedPost("draft-slug"));
 const dialect=new PgDialect();
 assert.ok(conditions.length>0);
 for(const condition of conditions){const query=dialect.sqlToQuery(condition);assert.match(query.sql,/published/);assert.deepEqual(query.params,[true]);}
 assert.equal(cacheConfigs.length,1,"public reads share one cached snapshot");
 assert.deepEqual(cacheConfigs[0].options,{tags:["published-posts"],revalidate:3600});
 const before=conditions.length,queriesBefore=queries;await mod.exports.getAllPosts();assert.equal(queries,queriesBefore+1);assert.equal(conditions.length,before,"admin list must retain drafts");
 mod.exports.revalidatePublishedPosts();
 assert.deepEqual(revalidatedTags,[{tag:"published-posts",profile:{expire:0}}]);
 for(const file of ["src/app/page.tsx","src/app/journal/page.tsx"])assert.match(fs.readFileSync(file,"utf8"),/getPublishedPosts\(\)/);
 assert.match(fs.readFileSync("src/app/journal/[slug]/page.tsx","utf8"),/getPublishedPost\(slug\)/);
 for(const file of ["src/app/api/admin/posts/route.ts","src/app/api/admin/posts/[slug]/route.ts"]){
  const source=fs.readFileSync(file,"utf8");
  const writes=(source.match(/await (writePost|deletePost)\(/g)||[]).length;
  assert.ok(writes>0);assert.equal((source.match(/revalidatePublishedPosts\(\)/g)||[]).length,writes,`${file}: every post write must expire the public snapshot`);
 }
 console.log("Public snapshot SQL requires published=true; drafts and unknown slugs are rejected; list pages omit bodies; snapshot is tagged and revalidates hourly; admin writes expire it; admin list retains drafts. No database used.");
})().catch(error=>{console.error(error);process.exitCode=1});
