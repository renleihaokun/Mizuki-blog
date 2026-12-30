---
title: 线性代数
published: 2026-12-30
pinned: false
description: ""
tags: [数学]
category: Note
licenseName: "CC BY 4.0"
author: renleihaokun
draft: true
date: 2026-12-30
pubDate: 2026-12-30
permalink: "xianxingdaishu"
---

## 考试警惕

计算量大，出题人自己都懒得算

## 记忆恢复

### 别忘

* 奇奇怪怪的有规律的行列式，试试加到第一行/列
* 求秩最简单的方法：化成行阶梯阵，剩几个非0行就是几
* 对 $(A \mid B)$ 只做初等行变换将 $A$ 化为 $E$，相当于同步左乘 $A^{-1}$，右边直接就是$A^{-1}B$。
* 抽象矩阵题凑出$AP=E$就能说明可逆+求出逆矩阵（前提方阵）

### 定义

* 克拉默法则：把X那列去挨个替换系数行列式的每一列，求出$D_n$，$X_n = D_n$  
* 逆矩阵计算原始公式：$A^{-1} = \frac{1}{\vert{}A\vert{}} A^*$  
* 伴随矩阵： $A^*$ 是由原矩阵每个元素的代数余子式组成、再**转置**后得到的矩阵
* 可逆：存在一个矩阵$P$，使得$AP=PA=E$
* 可逆矩阵一定是方阵（单向，不可反过来）