You're about to mint something. You click confirm. Your crypto wallet pops up with a number you didn't expect, in a unit you've never heard of, and a countdown that makes you feel like you have to decide right now.

> **Gwei. Base fee. Priority fee. Max fee. Gas limit.**

Five words, none of them explained, and your money is on the line.

I've been there. So let's take the pressure off and go through what each of these actually means, why they exist, and how to stop overpaying.

* * *

Why Do Fees Exist at All?
-------------------------

Start here, because it makes everything else make sense.

A blockchain is not a company server. Nobody owns it. There's no data center in Virginia running Ethereum. Instead, thousands of independent computers around the world (called validators) each keep a copy of the network and do the work of processing transactions.

Those people are not volunteers. They bought hardware, they run it, they pay for electricity. So when you ask the network to do something, you pay for the computation you're using. That payment is gas.

There's a second reason, and it's the more interesting one. If transactions were free, someone could flood the network with millions of junk transactions and jam it for everyone. Gas makes spam expensive. It's not just a payment; it's also a filter.

So gas is both a wage and a door lock.

* * *

Gas Is Work, Not Money
----------------------

Here's what trips up most people, including me for way too long a time.

> **Gas is not a currency. Gas is a unit of computational work.**

Sending ETH from one wallet to another always costs exactly 21,000 gas. Always. That number never changes, because the work involved never changes. Swapping tokens on a decentralized exchange costs more gas, because more is happening. Minting an NFT costs more still. Deploying a smart contract costs even more.

> **The work is fixed. What changes is the price of that work.**

Think of it like a print shop. Your document is ten pages. That's fixed. What you pay depends on the shop's rate that day. Pages are gas units. The rate is the gas price.

That rate is measured in **gwei**, a very small slice of ETH. One gwei is one billionth of an ETH. You'll see gas prices quoted like "0.15 gwei" or "12 gwei." That's the rate, not the total.

Your final cost is simple: gas used, multiplied by gas price.

![](https://storage.googleapis.com/papyrus_images/ce561e30d9566e2b05c983b9199735400b8d2636a6ef1f7b9bb6c46f97a0c775.svg)

* * *

Base Fee: The Part the Network Decides
--------------------------------------

Since an upgrade called EIP-1559 in 2021, every transaction fee is split into two parts. The first is the base fee.

You don't set the base fee. The network does so automatically, and **everyone in the same block pays the same rate.** It's not an auction. There's no guessing, and no outbidding your way to a lower price.

The way it adjusts is elegant. Ethereum aims for blocks to be about half full. If a block comes in more than half full, the network reads that as "demand is high" and raises the base fee for the next block by up to 12.5%. If a block comes in less than half full, it lowers the base fee by up to 12.5%. Block after block, roughly every twelve seconds.

So the base fee climbs during busy periods and falls during quiet ones, in small predictable steps rather than wild jumps. That's why fees today are much less chaotic than they were before 2021, when everyone had to guess a number and hope.

One detail that surprises people: **the base fee is burned.** It doesn't go to validators. It doesn't go to the Ethereum Foundation. It's permanently destroyed and removed from circulation. Every transaction on Ethereum slightly reduces the total supply of ETH.

* * *

Priority Fee: The Part You Decide
---------------------------------

The second part is the priority fee, also called the tip.

This goes to the validator, and it's your way of saying, "please include mine sooner." When the network is quiet, a tiny tip is plenty. When the network is busy, and lots of people want into the same block, higher tips get picked first.

> **This is the only part that's a bid.**

The base fee is a fixed rate everyone pays. The tip is where the real competition happens.

Your wallet suggests a tip automatically, and most of the time you can leave it alone. The tip only really matters when you're competing for a spot, like during a popular mint where thousands of people are trying to get in at the same second.

You'll also sometimes see a third number: **max fee**. That's your ceiling, the absolute most you're willing to pay per unit of gas. It has to cover the base fee plus your tip.

Here's the good news buried in that. If you set a max fee of 20 gwei and the base fee turns out to be 5, you don't pay 20. You pay what the network actually requires, and the difference comes back to you. Setting a generous ceiling doesn't mean spending it. It just means your transaction won't get stuck if the base fee rises while you're waiting.

* * *

Let's Actually Do the Maths
---------------------------

_(I wanted to do this because it takes me back to when my major was mathematics ![](https://cdn.jsdelivr.net/npm/emoji-datasource-apple/img/apple/64/1f604.png) )_ Numbers make this concrete, so here's a full example.

You send ETH to a friend. That's 21,000 gas, fixed. Say the base fee is 0.4 gwei and you tip 0.1 gwei. Your gas price is 0.5 gwei.

21,000 × 0.5 gwei = 10,500 gwei = **0.0000105 ETH**. Around two cents.

Now imagine a busy moment. A token launches, blocks fill, and the base fee ratchets up block by block until it hits 8 gwei. Everyone's tipping 0.5 to get in. Your gas price is now 8.5 gwei.

21,000 × 8.5 gwei = 178,500 gwei = **0.00017850 ETH**. Around thirty-four cents.

Seventeen times more expensive. For sending the exact same amount, doing the exact same work.

And also: still thirty-four cents. Hold onto that, because it matters for the next part.

* * *

Why Layer 2s Are So Much Cheaper
--------------------------------

Now the part that matters most for creators, because this is where your work is probably going to live.

Layer 2 networks, also called L2S, like Base, Optimism, and Arbitrum, are separate chains that sit on top of Ethereum. They handle transactions themselves, bundle thousands of them together, and then post a compressed summary back to Ethereum. Stella Achenbach wrote the ALANA explainer on how these layers stack, and it's worth reading alongside this:

![Blockchain Layers Explained](https://storage.googleapis.com/papyrus_images/27458e0dfbc40b802315acacc9f3157c.jpg)

[

### Blockchain Layers Explained

](https://paragraph.com/@the-alana-project/blockchain-layers-explained)

|  |  |
| --- | --- |
| ![ALANA's Blog](https://storage.googleapis.com/papyrus_images/00e93324db397232b59d6fad530d1a09.jpg)ALANA's Blog | Aug 5, 2024 |

Last time, we discussed the different public blockchain networks available and the fact that there are other types of blockchains besides the public ones. This time, we will take a closer look at the ...

|  |  |
| --- | --- |
| 0 collected | [Collect](/@the-alana-project/nft/bZX1nYdGBIaYDUHCMGLV) |

We'll focus on the economics here. When you transact on a layer 2, you're not buying space in an Ethereum block for yourself. You're buying a tiny fraction of a shared bundle. Thousands of people split one bill.

![](https://storage.googleapis.com/papyrus_images/75b96f1092ac9527fca7efc1094c83fd9a9035b10f781ffb39254c101598c2d1.svg)

That got dramatically cheaper in March 2024, when an upgrade called [**Dencun**](https://a16zcrypto.com/posts/article/understanding-dencun-upgrade-protodanksharding-surge-merge/) introduced something called **blobs**. Before blobs, L2s had to post their data using the same expensive space as regular Ethereum transactions. Blobs gave them a dedicated, much cheaper lane that automatically expires after about two weeks (which is fine, because it's only needed temporarily for verification). L2 fees dropped by 80 to 90 percent almost overnight.

Then in December 2025, the [**Fusaka**](https://consensys.io/ethereum-fusaka-upgrade) upgrade expanded blob capacity roughly eightfold and made blob pricing more stable. More lanes, less traffic, steadier prices.

Cheap is not free, though. On Base you're paying two things: a small execution fee for running on Base itself, plus a tiny share of the cost of posting that bundle back to Ethereum. Both move with demand. In practice, both are fractions of a cent.

* * *

The Receipt
-----------

Everything above is theory until you look at a real one. So here's a transaction from my own wallet, on Base, from March.

![](https://storage.googleapis.com/papyrus_images/7268628da0850cc1e301952a28aaefdd0912c1c26ef88ebe5e39afb0acacaf79.png)

A membership pass mint. Transaction fee: **0.00000069472391732 ETH**, which was **$0.001335** at the time. Gas price: 0.008486953 gwei.

One tenth of one cent.

That's the number that makes onchain work actually viable for creators. Not a promise about the future. A receipt from March. If you want to read every field on that page yourself, the [previous article in this series](https://paragraph.com/@the-alana-project) walks through it line by line.

* * *

The One That Actually Costs People Money
----------------------------------------

Separate from gas price, there's the **gas limit**. This is the maximum number of gas units you'll allow your transaction to consume.

Your wallet estimates this for you, and it's usually right. But if you set it too low, something genuinely annoying happens: the network starts executing your transaction, runs out of gas partway through, and reverts everything. Nothing happens. Except you still pay for the work that was already done.

That's the rule worth remembering:

> **A failed transaction still costs gas.**

The validators did the computation, so they get paid for it, even though the result was thrown away. This is also why you'll sometimes see a red "Fail" status on a block explorer with a fee attached. Someone paid for nothing.

* * *

So Why Does Gas Still Spike?
----------------------------

Because the base fee follows demand, and demand is not evenly spread.

The spikes come from moments, not trends. A hyped collection opens minting and fifty thousand people try to transact in the same thirty seconds. A token launches and traders race each other in. A big protocol gets exploited and everyone rushes to withdraw at once. A market crash sends liquidations cascading through lending platforms.

In all of those, blocks fill completely, the base fee ratchets up 12.5% per block, and within a couple of minutes the rate can be many times what it was.

There's also a quieter cause worth knowing about. Some traders run bots that watch pending transactions and pay enormous tips to get positioned ahead of them, usually to profit off a price movement they can see coming. This is called [**MEV**](https://chain.link/education-hub/maximal-extractable-value-mev), and during volatile periods those bots bid tips up sharply. You're not competing with people. You're competing with software that has better information and a bigger budget.

The good news is that spikes are almost always short. The base fee falls just as mechanically as it rises. If you're not in a hurry, waiting twenty minutes often costs you nothing and saves you a lot.

And one myth worth retiring: Ethereum mainnet is not permanently expensive anymore. Average mainnet gas fell about 93 percent over the past year, from around 7 gwei in early 2025 to well under 1 gwei through much of 2026, mostly because everyday activity moved to layer 2s and left the main chain uncongested. Most gas guides online still describe the 2021 world where a swap cost fifty dollars. That world is gone.

Which is why that thirty-four cent spike example matters. Even a seventeen-fold jump lands somewhere most people wouldn't notice. The panic reflex around gas is largely a memory now.

* * *

How to Not Overpay
------------------

A few habits that cover almost every situation:

*   **Work on a layer 2 when you can.** For most creator activity (minting, memberships, selling work, DAO voting) there's no real reason to be on mainnet.
    
*   **Check before you confirm.** [Etherscan's Gas Tracker](https://etherscan.io/gastracker) shows the current rate in real time. Ten seconds of looking tells you whether now is a normal moment or a spike.
    
*   **Avoid the crowd.** If a mint opens at a fixed time, that's the single most expensive minute to transact. Later is cheaper and the outcome is usually identical.
    
*   **Don't lower the gas limit to save money.** It doesn't work that way. The limit is a ceiling, not a bill, and setting it too low means paying for a transaction that fails.
    
*   **Leave a comfortable max fee.** You get refunded the difference. A tight ceiling gets you stuck, not a discount.
    

And then stop thinking about it. Understanding the mechanism is worth an afternoon. Optimizing fractions of a gwei is worth nothing, and it's time you could spend on the actual work.

* * *

The Part Nobody Tells Beginners
-------------------------------

Gas fees feel hostile at first because they're the moment the abstraction breaks. Everything else about Web3 can be explained with metaphors and good intentions, and then you hit a screen full of numbers you know nothing about.

But once you understand, it's not really that complicated. The network sets one number based on how busy it is. You set the other based on how fast you want in. That's it.

And the more you look at these numbers, the more you notice something: nobody is deciding your fee behind a curtain. There's no account manager, no regional pricing, no penalty for where you live or what passport you hold. The same rules apply to everyone, and you can verify it all on a block explorer.

Slightly annoying to learn. Much better than the alternative.

* * *

And whenever you need a hand, the ALANA team and community are always here to help. Just reach out on any of our channels (listed below).

* * *

Happy Week, ALANA Adventurers!

**This article was authored by** [**Sogand Nobahar**](https://www.linkedin.com/in/sogandnobahar/)**,** **a DAO member of The ALANA Project.**

![](https://storage.googleapis.com/papyrus_images/fbdcf248ef3fd8f9c63c628dcef403b7f4baf03f538922812422849222c3a77a.avif)

* * *

**Find The ALANA Project on:**

*   [**TELEGRAM**](https://t.me/+GFQH3yhIAJc0MTcy)
    
*   [**LINKEDIN**](https://www.linkedin.com/company/the-alana-project/)
    
*   [**FARCASTER**](https://warpcast.com/~/channel/thealanaproject)
    
*   [**YOUTUBE**](https://www.youtube.com/channel/UCD15TuEOTarAN9JATOQOd1A)
    
*   [**INSTAGRAM**](https://www.instagram.com/the_alana_project/)
    
*   [**TIKTOK**](https://www.tiktok.com/@the_alana_project)
    
*   [**X**](https://twitter.com/alana_xyz)