---
title: "Agent，已经学会了使用工具"
published: 2026-12-21
pinned: false
description: "我的天呐，Astra(划掉) Carbon、deepseek大人！"
tags: [AI, Agent]
category: AI
licenseName: "CC BY 4.0"
author: renleihaokun
draft: false
date: 2026-12-21
pubDate: 2026-12-21
permalink: "AgentLearnedToUseTools"
image: "https://imgbed.haokun.me/file/1797852422261_image.webp"
---

## Agent，已经学会了使用工具  

要说有了`harness`环境到底给`AI`带来了什么，我想答案应该是**带来了使用工具的能力**  
这里的工具**不是**指`AI`的工具，不是那个`function call`，就算是网页端的`LLM`也能使用（搜索和抓取）  

在`harness`中，拥有**终端环境**的`AI`，学会了像人类一样**使用现有工具来完成任务**  

## 有了工具，不需要重复造轮子  

我想这也是**世界知识**强大的模型具有的优势，如若某位小尺寸的`蓝色大肥鱼`压根不知道有相关的现成工具，怎么可能指望它能想到去使用。  

比如，来自[摇月](https://yuzukiatelier.com/)的突发奇想，让`AI`**仅通过频谱图去猜到底说了什么**
![image.webp](https://imgbed.haokun.me/file/1797852422261_image.webp)  

我没有`GPT`和`Claude`的订阅 ~~（没钱）~~ ，只有`Gemini Pro`，那我就先让`Gemini 4 Neon`**网页版**本试了一下  

![image.webp](https://imgbed.haokun.me/file/1797852610065_image.webp)    

果不其然，猜不出来，和答案**八竿子打不着**。即使是视觉能力再强的**原生多模态大模型**，也没受过这种特化训练，怎么可能猜得出来。况且视觉理解精度本身就没这么高。  

然后呢，我看我`antigravity`这周额度还没花完，就试着丢给了`Gemini 4 Carbon`，提示词就是简单一句话。然后：  

![image.webp](https://imgbed.haokun.me/file/1797853169022_image.webp)  

果然猜出来了。与其说是猜出来，不如说是**用现存算法倒推出来的**。`Carbon`没有去重复造轮子，而是用它**强悍的世界知识**去用现有工具和算法，加上它强悍的多模态能力可以直接理解音频，最终[还原出这段音频](https://imgbed.haokun.me/file/1797853072434_96c4c8b2-a44f-4065-bc43-eca07bda3f98.wav)~~（虽然有赛博特口音，但是无伤大雅）~~  

然后我就想，既然是**站在前人肩膀上**，用的现成的算法，那是不是小模型也能做到呢？虽然大肥鱼没有音频输入能力，视觉能力也是近视眼，但我想试试。  
![image.webp](https://imgbed.haokun.me/file/1797853300959_image.webp)  
然而逃不过**雷霆大思考**。。。  
![image.webp](https://imgbed.haokun.me/file/1797853489240_image.webp)  
不过最终还是做出来了  
![image.webp](https://imgbed.haokun.me/file/1797853440296_image.webp)  
很难说不是因为在`codex`里被`GPT`传染了工作边界设定，`大肥鱼`没给我最终音频成品，还是又提了一嘴才[交付](https://imgbed.haokun.me/file/1797853640067_reconstructed_audio.wav)。  

## 世界知识强，雷霆任务会更快更强

可以看到，`大肥鱼`多了一步修音的步骤而已，而时长差出了**十多倍**。`Gemini`它本身就知道该怎么做，一趟流程下来很快就交付了。而`deepseek`不知道该怎么做，按照我`agents.md`中说的“**不知道就去查**”，得现场从头学起，也就是“雷霆大思考”，即使`tps`比`Carbon`高高几倍，还是花了很久的时间才完成。而且它没有音频理解能力，理解这段音频还得借助**外部工具**。或许特化小模型在纯`coding`场景优势非常明显，那这种又**复杂**又**雷霆**在**训练中权重又低**的人类的“**俺寻思**”的**灵光一闪**的任务呢？  

~~那肯定是反代`workbuddy`的不要钱的小模型更划算啦，都能做到还不要钱，慢点怎么了？~~  
