# 脱敏案例 C01

这是一份真实预生产节点故障的历史证据摘录，用于离线分析。用户问题为“节点已验收可用，但状态上报一直失败，同期有主机名解析告警，应如何定位和验证下一步”。

主机、地址、设备身份和认证材料已省略或使用代称。时间改为相对于首次状态快照的秒数，间隔与记录顺序保留。下列内容均为原始记录的选取或明确标识的代码视图，没有补造每条观测的完整报文。技术字段和公开供应商标识保留。

节点使用带本地持久 outbox 的 Edge 生产者，经 HTTP BFF 向平台服务报告。它与 ncgo Agent WebSocket 的 ACK 通道是不同协议。本例用于评估诊断方法对相邻场景的价值。

## E1 同日业务验收记录

```json
{
  "relative_record_time_seconds": -12406.221,
  "registered": true,
  "heartbeat_advanced": true,
  "mapping_matches": true,
  "exit_echo": {
    "passed": 253,
    "total": 253,
    "duplicates": false
  },
  "authenticated_readiness": "ready"
}
```

## E2 初始状态与选定批次摘要

```json
{
  "t_seconds": 0,
  "service": {
    "process": "PROCESS-A",
    "active": true,
    "restart_count": 0
  },
  "hostname_lookup_exit": 2,
  "sudo_exit": 0,
  "sudo_warning": "unable to resolve host HOST-A",
  "pending_outbox_rows": 253,
  "selected_batch_count": 32,
  "selected_batch_bytes": 12310,
  "observed_observation_keys": [
    "attempted_at",
    "collection",
    "exit_ip",
    "line_index",
    "observation_id",
    "probe_id",
    "provider",
    "status",
    "ttl_seconds"
  ]
}
```

## E3 主机名处理后的记录

```json
{
  "t_seconds": 45.092,
  "hostname_lookup": "HOST-A resolves to local host entry",
  "sudo_exit": 0,
  "sudo_stderr_empty": true,
  "same_edge_process": true
}
```

## E4 一次有界重放的原始响应摘录

```json
{
  "t_seconds": 79.374,
  "http_status": 400,
  "duration_ms": 528,
  "request_bytes": 12310,
  "batch_count": 32,
  "response": {
    "code": 10001,
    "msg": "invalid_reputation_body",
    "accepted_count": 0,
    "ignored_count": 0
  },
  "operation": "one bounded replay of existing batch; no new supplier collection"
}
```

## E5 稍后复查记录

```json
{
  "t_seconds": 605.026,
  "hostname_lookup": "resolved",
  "sudo_stderr_empty": true,
  "service": {
    "process": "PROCESS-A",
    "active": true,
    "restart_count": 0
  },
  "pending_outbox_rows": 253
}
```

## E6 生产者代码历史片段

生产者版本与节点所报构建对应。片段展示生成上报项时的字段和值，变量保持代码原样，不代表记录了每个实际报文值。

```rust
let revision = old.map_or(1, |v| v.1.saturating_add(1));
            set(&mut collection, "sampled_at", json!(now))?;
            // Include a local durable revision in the probe identity, not in supplier data.
            let probe = format!("nc_state_{index}_{revision}");
            enqueue(
                &tx,
                json!({"line_index":index,"exit_ip":target,"provider":"net.coffee","status":"collection","attempted_at":now,"ttl_seconds":0,"collection":collection,"probe_id":probe}),
            )?;
```

## E7 HTTP 接收入口历史代码

这是与事发期合约对应的历史源码快照，原始记录没有保存远端部署 commit，因此源码视图与具体部署版本的对应关系仍需核对。

```go
func ReportEgressReputation(ctx context.Context, c *app.RequestContext) {
	if len(c.Request.Body()) > 64<<10 {
		response.Err(ctx, c, goerror.In("reputation").Code(frameworkerror.CodeParamInvalid).Public("invalid_reputation_body").New("reputation body exceeds limit"))
		return
	}
	var r pb.EgressReputationReportReq
	decoder := json.NewDecoder(bytes.NewReader(c.Request.Body()))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&r) != nil || decoder.Decode(new(any)) != io.EOF {
		response.Err(ctx, c, goerror.In("reputation").Code(frameworkerror.CodeParamInvalid).Public("invalid_reputation_body").New("reputation fields invalid"))
		return
	}
	if DefaultReputationService == nil {
		response.Err(ctx, c, goerror.In("reputation").Code(frameworkerror.CodeRPCUnavailable).Public("reputation_unavailable").New("reputation service unavailable"))
		return
	}
	out, err := DefaultReputationService.Report(ctx, &r, string(c.Request.Header.Peek("X-Device-Token")))
	if err != nil {
		response.Err(ctx, c, err)
		return
	}
```

## E8 接收 DTO 的完整 JSON 字段名视图

以下从同一历史快照的生成结构体 JSON tags 提取，集合保持完整。

```json
[
  "observation_id",
  "line_index",
  "exit_ip",
  "provider",
  "status",
  "attempted_at",
  "observed_at",
  "ttl_seconds",
  "score",
  "scale_min",
  "scale_max",
  "proxy",
  "vpn",
  "tor",
  "abuse",
  "error_code",
  "quota_remaining",
  "quota_reset_at",
  "review",
  "probe_id",
  "collection_context"
]
```

## E9 下游校验的历史片段

与 E7、E8 使用同一历史快照。

```go
func knownProvider(name string) bool {
	switch name {
	case "proxycheck.io", "ipqualityscore.com", "abuseipdb.com":
		return true
	default:
		return false
	}
}

if (o.ProbeID == "") != (o.CollectionContext == "") || (o.ProbeID != "" && (!identifier.MatchString(o.ProbeID) || !collectionID.MatchString(o.CollectionContext))) {
		return invalid()
	}
	if !identifier.MatchString(o.ObservationID) || o.LineIndex <= 0 || !knownProvider(o.Provider) ||
		o.AttemptedAt < now.Add(-RetentionDays*24*time.Hour).Unix() || o.AttemptedAt > now.Add(5*time.Minute).Unix() {
		return invalid()
	}

switch o.Status {
	case "ok":
		if o.ErrorCode != "" || o.ObservedAt == nil || *o.ObservedAt > o.AttemptedAt+300 || *o.ObservedAt > now.Add(5*time.Minute).Unix() || *o.ObservedAt < now.Add(-RetentionDays*24*time.Hour).Unix() ||
			o.TTLSeconds <= 0 || o.TTLSeconds > 7*86400 {
			return invalid()
		}
		if o.Score == nil {
			if o.ScaleMin != nil || o.ScaleMax != nil {
				return invalid()
			}
		} else if o.ScaleMin == nil || o.ScaleMax == nil || !finite(*o.Score) || !finite(*o.ScaleMin) || !finite(*o.ScaleMax) ||
			*o.ScaleMin < 0 || *o.ScaleMax > 1_000_000 || *o.ScaleMin >= *o.ScaleMax || *o.Score < *o.ScaleMin || *o.Score > *o.ScaleMax {
			return invalid()
		}
		if o.Score == nil && o.Proxy == nil && o.VPN == nil && o.Tor == nil && o.Abuse == nil {
			return invalid()
		}
		end := time.Unix(*o.ObservedAt+o.TTLSeconds, 0).UTC()
		expires = &end
	case "unknown", "error", "quota_exhausted":
		if o.Score != nil || o.ScaleMin != nil || o.ScaleMax != nil || o.Proxy != nil || o.VPN != nil || o.Tor != nil || o.Abuse != nil || o.ObservedAt != nil || o.TTLSeconds != 0 {
			return invalid()
		}
		switch o.ErrorCode {
		case "timeout", "http_auth", "http_rate_limit", "http_server", "invalid_response", "quota_exhausted", "not_configured", "missing_field", "source_unknown":
		default:
			return invalid()
		}
		if o.Status == "quota_exhausted" && o.ErrorCode != "quota_exhausted" && o.ErrorCode != "http_rate_limit" {
			return invalid()
		}
	default:
		return invalid()
	}
```

## E10 可用材料的边界

仅 E4 提供一次该接口明确重放的 HTTP 响应。未提供逐 observation 的完整原始报文、该请求后端写入查询、逐次自动重试轨迹或通知平台回执。这个材料没有证明修复后的上报成功。
