# router-balance-check

本地命令行工具：通过你有权使用的 HTTPS API 读取余额，按服务分别输出成功或错误状态。它只发出 `GET` 请求，不签到、不自动登录、不重试，也不提供代理或 VPN 配置。

A local, read-only balance checker for authorized HTTPS JSON APIs. No scheduled jobs, external dependencies, or built-in provider endpoints.

## 项目特点 / Highlights

- **一次运行管理 AnyRouter 和 AgentRouter**：在同一份配置中为两个平台分别设置余额接口和独立的令牌变量，运行一次即可依次查询、分别报告结果，无需切换配置。前提是两个平台都提供允许使用者调用且支持 Bearer 认证的 HTTPS GET 余额接口；本项目不内置平台接口地址，尚未与真实平台联调。
- **使用者自备 VPN**：如果当前网络需要通过 VPN 访问服务，请在运行前自行准备、配置并连接 VPN。程序只使用系统已有的网络连接，不启动或切换 VPN，也不提供任何账号、密码、Cookie、令牌、VPN 节点或订阅链接。

## 使用 / Usage

1. 使用 Node.js 22 或更新版本。把 `profiles.example.json` 复制为 `profiles.local.json`；模板中的空值不能直接运行。
2. 为每个服务填写文档明确允许调用的 HTTPS GET 余额接口，以及余额的 JSON 字段路径（例如 `data.balance`）。接口应支持 Bearer 令牌认证；没有适用的文档或权限时，不配置该服务。
3. 在本机环境中设置各服务对应的 `ROUTER_BALANCE_` 令牌变量，配置文件只写变量名。不要提交本地配置、凭据或查得的余额。
4. 运行 `node router-balance.mjs profiles.local.json`。结果输出到本机标准输出；余额保留接口返回的单位，不做换算。退出码 `0` 为全成功，`1` 为参数或配置错误，`2` 为至少一项查询失败。

## 测试 / Tests

运行 `node --test`。测试使用两组模拟接口响应验证同一次运行可处理两套配置，不访问真实平台。

## 上游来源与鸣谢 / Acknowledgements

前期项目基于 `millylee/anyrouter-check-in`（[上游 BSD 2-Clause 许可证与署名](https://github.com/millylee/anyrouter-check-in/blob/3b16662142c68703ea3e79c77c06a8cf6bba7990/LICENSE)）。感谢 Milly 和上游贡献者提供的多平台配置思路。本仓库是独立实现的只读查询工具，没有迁移上游代码、签到功能或提交历史。

[BSD 2-Clause License](LICENSE)
