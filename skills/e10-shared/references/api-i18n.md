# 接口速查：i18n（7 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `i18n.currency.v1.getAllCurrencies` | POST | `/api/i18n/currency/v1/getAllCurrencies` | 获取所有币种 | — |
| `i18n.currency.v1.getBaseCurrency` | POST | `/api/i18n/currency/v1/getBaseCurrency` | 获取本位币 | — |
| `i18n.currency.v1.getCurrency` | POST | `/api/i18n/currency/v1/getCurrency` | 根据币符或者币种id获取币种 | — |
| `i18n.currency.v1.getEnabledCurrencies` | POST | `/api/i18n/currency/v1/getEnabledCurrencies` | 获取已启用币种 | — |
| `i18n.rate.v1.getCurrentFXRate` | POST | `/api/i18n/rate/v1/getCurrentFXRate` | 获取实时汇率 | — |
| `i18n.rate.v1.getPeriodFXRate` | POST | `/api/i18n/rate/v1/getPeriodFXRate` | 获取期间汇率 | FXRateRange |
| `i18n.rate.v1.getTargetDateFXRate` | POST | `/api/i18n/rate/v1/getTargetDateFXRate` | 获取指定日期汇率 | FXRateDate |
