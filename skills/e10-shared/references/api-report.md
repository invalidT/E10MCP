# 接口速查：report（9 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `blog.v2.createBlog` | POST | `/blog/v2/createBlog` | 新建日报 | userid（可自动注入）、blogTime、content |
| `blog.v2.queryBlog` | POST | `/blog/v2/queryBlog` | 查询日报 | userIds、startDate、endDate |
| `blog.v2.queryBlogStatistic` | POST | `/blog/v2/queryBlogStatistic` | 日报统计 | userIds、startDate、endDate |
| `blog.v2.queryDateBlog` | POST | `/blog/v2/queryDateBlog` | 按更新时间查询团队日报 | startDate、endDate |
| `blog.v2.updateBlog` | POST | `/blog/v2/updateBlog` | 编辑日报 | userid（可自动注入）、blogId、blogTime、content |
| `workreport.v2.createWorkreport` | POST | `/workreport/v2/createWorkreport` | 新建报告 | userid（可自动注入）、year、serialNumber、type、content、summary、plan |
| `workreport.v2.queryWorkreport` | POST | `/workreport/v2/queryWorkreport` | 查询报告 | userIds、startDate、endDate |
| `workreport.v2.queryWorkreportSta` | POST | `/workreport/v2/queryWorkreportSta` | 报告统计 | userIds、year、type |
| `workreport.v2.updateWorkreport` | POST | `/workreport/v2/updateWorkreport` | 修改报告 | userid（可自动注入）、workreportId、paramName、paramVal |
