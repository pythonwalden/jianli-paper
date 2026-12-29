export const style = {
  color: "#a52b35",
  size: 14,
  line: 1.65,
  gap: 16,
  pad: 34,
  nameSize: 29,
  heading: 17,
};
export const row = (title = "", date = "", sub = "", city = "", body = "") => ({
  title,
  date,
  sub,
  city,
  body,
});
export const section = (title, type = "work", items = [row()]) => ({
  title,
  type,
  items,
});
export const demo = {
  title: "林知远的求职简历",
  style,
  person: {
    name: "林知远",
    info: "求职意向：后端开发工程师\n138 0000 0000   |   lin@example.com   |   杭州\nGitHub：github.com/example   |   个人主页：example.com",
    photo: "demo.jpg",
    school: "哈尔滨工业大学",
  },
  sections: [
    section("教育经历", "edu", [
      row(
        "哈尔滨工业大学",
        "2024年09月 - 2027年06月",
        "计算机技术  ·  硕士  ·  计算学部",
        "哈尔滨",
      ),
      row(
        "郑州大学",
        "2020年09月 - 2024年06月",
        "软件工程  ·  本科  ·  软件学院",
        "郑州",
      ),
    ]),
    section("个人总结", "text", [
      row(
        "",
        "",
        "",
        "",
        "计算机技术硕士在读，专注于 **Java 后端开发** 与 **分布式系统**。有从需求分析到上线运维的完整项目经验，熟悉高并发场景下的缓存设计、数据库优化与服务监控。",
      ),
    ]),
    section("专业技能", "skills", [
      row(
        "",
        "",
        "",
        "",
        "- **编程语言**：熟练使用 Java，掌握集合、并发编程与 JVM 调优，熟悉 Python 和 SQL。\n- **开发框架**：熟悉 Spring Boot、Spring Cloud、MyBatis，能独立设计 RESTful API。\n- **数据存储**：掌握 MySQL 索引与事务机制，熟悉 Redis 缓存策略及常见问题。\n- **开发工具**：Git、Linux、Docker、Maven、Jenkins。",
      ),
    ]),
    section("实习经历", "work", [
      row(
        "星河云计算科技有限公司",
        "2025年06月 - 2025年09月",
        "后端开发实习生  ·  基础平台部",
        "杭州",
        "- **服务优化**：分析订单查询链路，通过覆盖索引和批量读取，将接口 P95 耗时从 420 ms 降至 160 ms。\n- **缓存设计**：为热点商品引入分层缓存与互斥更新，高峰期数据库查询量下降 35%。\n- **质量保障**：补充支付回调与库存扣减的集成测试，覆盖重复请求、超时重试等异常场景。",
      ),
    ]),
    section("项目经历", "project", [
      row(
        "拾光 · 校园活动预约平台",
        "2025年03月 - 2025年05月",
        "项目负责人  |  Spring Boot、Redis、MySQL、RabbitMQ",
        "",
        "- 负责活动发布、预约、签到三个核心模块，设计按时段管理的场地库存模型。\n- 使用 Redis 原子扣减与异步消息处理预约请求，通过唯一约束防止重复报名。\n- 搭建压力测试环境，模拟开抢时的并发访问，验证库存和实际预约记录一致。",
      ),
    ]),
    section("荣誉奖项", "award", [
      row(
        "",
        "",
        "",
        "",
        "- 研究生学业一等奖学金（2025）  ·  全国大学生软件设计大赛省级二等奖（2023）",
      ),
    ]),
  ],
};
