# router-balance-check

本地命令行工具：通过你有权使用的 HTTPS API 读取余额，按服务分别输出成功或错误状态。它只发出 `GET` 请求，不签到、不自动登录、不重试，也不提供代理或 VPN 配置。

A local, read-only balance checker for authorized HTTPS JSON APIs. No scheduled jobs, external dependencies, or built-in provider endpoints.

## 使用 / Usage

1. 使用 Node.js 22 或更新版本。把 `profiles.example.json` 复制为 `profiles.local.json`；模板中的空值不能直接运行。
2. 为每个服务填写文档明确允许调用的 HTTPS GET 余额接口，以及余额的 JSON 字段路径（例如 `data.balance`）。接口应支持 Bearer 令牌认证；没有适用的文档或权限时，不配置该服务。
3. 在本机环境中设置各服务对应的 `ROUTER_BALANCE_` 令牌变量，配置文件只写变量名。网络由使用者在本机自行配置；不要提交账号、令牌、订阅地址、节点或查得的余额。
4. 运行 `node router-balance.mjs profiles.local.json`。结果输出到本机标准输出；余额保留接口返回的单位，不做换算。退出码 `0` 为全成功，`1` 为参数或配置错误，`2` 为至少一项查询失败。

## 测试 / Tests

运行 `node --test`。测试仅使用模拟响应，不访问真实平台；本项目不预设或宣称已验证任何服务商的接口。

[BSD 2-Clause License](LICENSE)
