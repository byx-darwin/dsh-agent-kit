# B 路径现有命令清单

这是一份静态操作清单，使用现有 jq 与 shasum 处理已脱敏案例副本。先把阅读和准备时间记入设置阶段，再运行命令并保存观察。输入文件已提前准备，其制作时间不在本轮计时内。

在本目录打开终端后运行下面命令。

```sh
jq -e 'type == "object"' inputs/E1-business-check.json inputs/E2-before.json inputs/E3-hostname-check.json inputs/E4-replay-response.json inputs/E5-after.json
```

核对时间顺序。

```sh
jq -s '{times:map(.t_seconds),ordered:(map(.t_seconds)==(map(.t_seconds)|sort))}' inputs/E2-before.json inputs/E3-hostname-check.json inputs/E4-replay-response.json inputs/E5-after.json
```

核对相同进程与主机名处理记录。

```sh
jq -s '{same_process:(.[0].service.process==.[2].service.process),recorded_unchanged:.[1].same_edge_process}' inputs/E2-before.json inputs/E3-hostname-check.json inputs/E5-after.json
```

从 E7 原文核对历史大小门槛，再比较请求大小及接受计数。

```sh
jq '{request_bytes,within_65536_bytes:(.request_bytes<=65536),batch_count,accepted:.response.accepted_count,ignored:.response.ignored_count}' inputs/E4-replay-response.json
```

核对批次与前后待发数量。

```sh
jq -s '{batch_within_pending:(.[1].batch_count<=.[0].pending_outbox_rows),before:.[0].pending_outbox_rows,after:.[2].pending_outbox_rows,count_equal:(.[0].pending_outbox_rows==.[2].pending_outbox_rows)}' inputs/E2-before.json inputs/E4-replay-response.json inputs/E5-after.json
```

计算观测字段与已给历史 DTO 的差集。

```sh
jq -n --slurpfile observed inputs/E2-before.json --slurpfile dto inputs/E8-dto-fields.json '$observed[0].observed_observation_keys - $dto[0]'
```

核对本目录副本与交付时的指纹。

```sh
shasum -a 256 -c inputs/SHA256SUMS
```

命令输出形成机械检查观察。部署版本对应、字段业务含义和最终交付结论，回到 case.md 原文判断并列出未知。
