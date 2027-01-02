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

### 警惕

* 别加法想成减法
* 别多求题目没让求的东西

### 别忘

* 奇奇怪怪的有规律的行列式，试试加到第一行/列
* 求秩最简单的方法：化成行阶梯阵，剩几个非0行就是几
* 对 $(A \mid B)$ 只做初等行变换将 $A$ 化为 $E$，相当于同步左乘 $A^{-1}$，右边直接就是$A^{-1}B$。
* 抽象矩阵题凑出$AP=E$就能说明可逆+求出逆矩阵（前提方阵）
* 求秩/最大无关组，化成行阶梯阵算秩
* 代数余子式里面自带-1的m+n次方$A_{ij} = (-1)^{i+j} M_{ij}$
* 副对角线行列式别忘了乘 $(-1)^{\frac{n(n-1)}{2}}$
* I也是单位矩阵的符号
* 矩阵相乘有结合律和分配律
* 伴随矩阵别忘了要转置
* $(A|E)$求逆矩阵只能行变换
* 方阵中：线性无关=满秩=矩阵行列式不为0
* 求某个矩阵对应某特征值的特征向量其实就是解方程把X解出来+$k \neq 0$
* 别忘了算正定二次型只需要顺序主子式全大于 $0$
* 线性组合的系数没有任何限制，线性无关也有一种线性组合
* 齐次线性方程组 $Ax = \mathbf{0}$ 永远有解，要么只有唯一零解（系数矩阵满秩），要么有无穷多个解（系数矩阵不满秩）

### 定义

* 克拉默法则：把X那列去挨个替换系数行列式的每一列，求出$D_n$，$X_n = D_n$  
* 逆矩阵计算原始公式：$A^{-1} = \frac{1}{\vert{}A\vert{}} A^*$  
* 伴随矩阵： $A^*$ 是由原矩阵每个元素的代数余子式组成、再**转置**后得到的矩阵
* 可逆：存在一个矩阵$P$，使得$AP=PA=E$
* 可逆矩阵一定是方阵（单向，不可反过来）
* 向量整体线性无关则部分无关
* 逆序数=SUM(每一个数后面比他小的数的个数)
* A,B可逆，AB也可逆。$(AB)(B^{-1}A^{-1}) = E$，即 $(AB)^{-1} = B^{-1}A^{-1}$
* $\vert{}kB\vert{} = k^n \vert{}B\vert{}$；$\vert{}A^{-1}\vert{} = \frac{1}{\vert{}A\vert{}} = \frac{1}{2}$
* 0没有逆矩阵，他和谁都乘不出单位矩阵
* 施密特正交化掰直：$\boldsymbol{\beta}_1 = \boldsymbol{\alpha}_1, \qquad \boldsymbol{\beta}_2 = \boldsymbol{\alpha}_2 - \frac{\boldsymbol{\beta}_1^T\boldsymbol{\alpha}_2}{\boldsymbol{\beta}_1^T\boldsymbol{\beta}_1}\boldsymbol{\beta}_1$
* $n$ 阶正交矩阵 $A$ 满足：$A^T A = E$