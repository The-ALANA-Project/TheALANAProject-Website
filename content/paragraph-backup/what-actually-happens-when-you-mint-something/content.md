> Wallet signatures, smart contracts, token creation, and where your file really lives**.**

You upload your file. Set a price. Click **Mint**.

Your wallet opens. You confirm something. A circle spins for a few seconds, and eventually a green checkmark appears. Congratulations. Your work is now onchain.

**Or is it?**

I remember how simple the process looked compared to how little I understood about what had actually happened. And considering that we are talking about ownership, contracts, money, and potentially the long-term record of our creative work, I think that's a reasonable thing to question.

I have since used minting as part of documenting pieces from my own archive. The more I worked with it, the more I realized that understanding the process matters just as much as understanding the result.

So let's look at what happens between clicking that button and seeing a token in your wallet. **No coding required. Just the things I wish someone had explained to me earlier.**

* * *

**First, Why Do We Call It Minting?**
-------------------------------------

The word originally stems from physical coin production. A mint is a place where currency is made. A blank piece of metal becomes a coin through a controlled process that gives it an official identity.

In blockchain terminology, minting means creating a new token.

Not uploading an image. Not transferring an existing token. It means creating a new entry according to the rules of a [smart contract](https://the-alana-project.xyz/blog/the-101-of-smart-contracts).

And there is an interesting detail here.

When an NFT is minted using the ERC-721 [token standard](https://the-alana-project.xyz/blog/tokens-and-standards-explained), the blockchain normally records a **Transfer** event showing that the token came from a special address:

`0x0000000000000000000000000000000000000000`

This is called the **zero address**, sometimes referred to as the null address.

It doesn't mean that somebody secretly sent you something from an empty wallet. It's a technical convention used to show that a token was created rather than transferred from a previous owner. I like this detail because it separates two things we often confuse: creating a work and creating its digital record.

**The work might have existed for years. The token is new.**

* * *

**What Actually Happens? Six Steps**
------------------------------------

For a typical mint on Ethereum or an [L2 network of Ethereum such as Base or Optimism](https://the-alana-project.xyz/blog/blockchain-layers-explained), the process looks roughly like this:

1.  You click Mint and the website prepares a request.
    
2.  Your wallet asks you to authorize it.
    
3.  The signed transaction is submitted to the network.
    
4.  A smart contract executes its instructions.
    
5.  A new token is created and assigned to an address.
    
6.  The transaction becomes part of the blockchain's public history.
    

Six steps hidden behind one button.

![](https://storage.googleapis.com/papyrus_images/198453ace885faec0d1b9fceecba7ee0abda529bd8a4462a1c774dfbe0b0ecde.png)

_Six steps behind one button, and the three pieces a token is actually made of._

Of course, some platforms combine or automate parts of this process. But understanding the basic version makes the variations much easier to follow.

  

### **1\. You Click Mint. Nothing Is on the Blockchain Yet.**

**This is probably the first misunderstanding worth clearing up.**

Clicking Mint on a website does not, by itself, create a token. In a normal wallet-confirmed process, the website prepares a transaction request. It identifies the smart contract you want to interact with and the action you want to perform.

Think of the website as an interface that prepares instructions.

It might ask the contract to mint one token, collect a payment, or assign the new token to a particular wallet address. But at this point, the request has not been executed onchain.

This distinction matters because we often treat websites as if they are the systems doing everything. In Web3, the website, the wallet, and the smart contract have different roles. Knowing which part controls what is the first step to understanding what you actually own.

  

### **2\. Your Wallet Asks You to Sign**

Now comes the familiar wallet pop-up.

For most of us, this is the moment when we read three words, recognize a familiar platform, and click Confirm.

**Not necessarily our best habit.**

When your wallet signs a transaction, it uses cryptography to authorize a particular request. Your private key is used to produce the signature without being disclosed to the website. The network can verify that the signature is valid without needing access to your private key.

If the concept of public and private keys still feels confusing, [Stella Achenbach](https://www.linkedin.com/in/stella-achenbach/) explains it through a rather practical house metaphor in [_Web3 Wallets: Your Keys, Your House_](https://paragraph.com/@the-alana-project/web3-wallets-your-keys,-your-house).

There is one thing I want to clarify here, particularly for beginners.

**Not every signing request is a transaction, and not every request that costs no gas is harmless.**

A wallet can ask you to sign a message without immediately changing anything onchain. Some messages simply verify that you control an address. Others can authorize actions that happen later, including permission for a contract to use or transfer tokens.

A regular blockchain transaction is different. It is submitted to the network for execution and normally requires a gas fee.

**The practical rule is simple: read what your wallet is asking you to authorize.**

If you expected to mint an artwork but your wallet is asking for unlimited token approval, don't assume it's part of the process. A green Confirm button is not a security assessment.

  

### **3\. Your Transaction Goes to the Network**

Once authorized, the transaction is submitted to the blockchain network.

On Ethereum, pending transactions typically enter a waiting pool called the **mempool**, where they can be selected for inclusion in a block. On networks such as Base, the process is slightly different because a sequencer receives and orders transactions.

The underlying idea remains the same: your request has been submitted, but it still needs to be processed.

**This is also where** [**gas fees**](https://the-alana-project.xyz/blog/gas-fees-explained) **come into play.**

As explained in my [previous guide](https://the-alana-project.xyz/blog/gas-fees-explained), gas fees are the cost of processing transactions and running operations on a blockchain. Different actions require different amounts of computation, and network demand influences the price of that computation.

At this stage, your transaction may show as **Pending**. This means the request is on its way, not that your token already exists.

  

### **4\. The Smart Contract Does Its Work**

Now we get to the part that actually determines whether your mint will succeed.

A smart contract is a mini program deployed on a blockchain. It contains rules for what can happen and under which conditions. When your transaction is executed, the contract checks the relevant rules. It can check, but is not limited to, the following:

*   Is the mint open?
    
*   Is there still supply available?
    
*   Has the correct payment been sent?
    
*   Is this wallet allowed to mint?
    
*   Has the wallet already reached its minting limit?
    

The exact checks depend on how the contract was designed. If the conditions are satisfied, the contract can proceed with creating the token.

**If not, the transaction may fail or _revert_.**

And here is the slightly annoying detail: if the network has already processed a failed transaction, you generally still pay gas for the work performed, even though the mint did not happen. You have paid for a process that produced nothing.

That feels almost familiar to anyone working in creative production.

As we now know, a contract simply executes the instructions it was given. It does not decide whether your artwork is good, original, valuable, or even yours.

  

### **5\. A Token Is Created**

If the transaction succeeds, the smart contract creates the token unless it is a contract that mints tokens **on-demand**.

For an ERC-721 NFT, the contract assigns a **token ID** and records which address owns it. A token ID is a number identifying a particular token within its contract.

For example, Token ID 5 is not necessarily the fifth NFT on an entire blockchain. It is simply the token identified as 5 within that specific contract. This is why both the contract address and token ID matter. Together, they identify the token.

The contract also tracks its ownership, which can change if the token is transferred or sold. And this is where token standards become important. If the following numbers mean very little to you, I recommend [_NFTs Explained_](https://the-alana-project.xyz/blog/nfts-explained)_,_ which explains their standards in more detail. But in a nutshell:

*   **ERC-721** is commonly used for individually identifiable NFTs, including one-of-one artworks and digital certificates.
    
*   **ERC-1155** supports multiple token types within a single contract and can be useful for editions, memberships, and other collections.
    

The important part for now is that the mint creates a token according to an agreed technical structure. It doesn't automatically place your image, 3D model, video, or other creative file on the blockchain. That is a separate question, and probably one of the most important in this article.

**But first, one final step.**

  

### **6\. Your Transaction Becomes Part of a Block**

The transaction is included in a block, and the blockchain records its result. You can now track information such as:

*   **Transaction hash:** the identifier for this transaction.
    
*   **Block number:** the block that contains it.
    
*   **Timestamp:** the time recorded for that block.
    
*   **Status:** whether the execution succeeded or failed.
    
*   **Token transfer:** the record showing the new NFT being minted to its recipient.
    

An explorer such as [BaseScan](https://basescan.org/) or [Etherscan](https://etherscan.io/) makes these details readable.

One technical distinction: seeing a successful transaction does not always mean it has reached the network's strongest level of finality. This can take longer, especially on L2 networks. But once finalized, the transaction becomes part of a public record that can be independently checked.

In [_Reading a Block Explorer_](https://paragraph.com/@the-alana-project/reading-a-block-explorer), I explain how to read these fields rather than simply trusting a platform's confirmation message, because I believe there is a significant difference between being told that something happened and being able to verify it yourself.

* * *

**An Example: One Piece, One Public Record**
--------------------------------------------

Here is a record from my own archive: [_Persistenza #12_](https://manifold.xyz/@nobahardesign/contract/121364720/5), a bracelet made from fragments of earlier jewelry, part of a closed series of 100 on the Base Blockchain:

![](https://storage.googleapis.com/papyrus_images/e6bd767df5bdeac6d3768d92744b212ea4a51067f09ceebce4f5cd1b30cdd5a8.png)

[

Persistenza #12 by Nobahar Design
---------------------------------

Persistenza #12 by Sogand Nobahar. Number 12 of a closed series of 100 unique works, made from fragments of the artist's own creative archive. Sintered nylon (PA12) and pigment on bracelet "M"...

https://manifold.xyz

![Persistenza #12 by Nobahar Design](https://storage.googleapis.com/papyrus_images/bdfc624e1d9f3b030e2552cded60b0add14dd1b6d9cd6d26836cf4f11ff1c675.jpg)

](https://manifold.xyz/@nobahardesign/contract/121364720/5)

![](https://storage.googleapis.com/papyrus_images/660e9a81c1b8449bf4cd9e07dba33c82c2fae00709ab7d4786a60845c71c70fb.png)

_The mint of Persistenza #12 on Base, as the block explorer records it._

The block explorer cannot show the button I clicked, or what my wallet displayed before I confirmed. It cannot show the bracelet either. But it can show what happened onchain.

The status reads Success. The timestamp records when the transaction was included in a block. The From field shows the address that submitted it, and Interacted With identifies the contract that carried out the mint.

Under **ERC-721** Tokens Transferred, the new token appears as Token ID 5, sent from the zero address, `0x000...000`, to my wallet. The convention from the beginning of this article, in my own transaction.

The recorded fee was 0.00000115075454105 ETH. Less than a third of a cent.

And remember token ID 5 from earlier? The piece is called #12. Its token ID is 5. The name is mine. The ID is the contract's counter, the order in which I minted them. Two numbering systems for one object, and only one of them lives onchain.

None of this proves that I made the bracelet, or what holding the token entitles anyone to. That has to be stated, and backed by something outside the chain. But it gives us a public record of the mint that anyone can independently verify.

**And that is considerably more useful than a green checkmark.**

* * *

**Now, Where Is Your Actual Artwork?**
--------------------------------------

Here is the question I find much more interesting from a creator's point of view:

> **When you mint an NFT, where does the artwork go?**

In most cases, the image, animation, music file, or 3D model is not stored directly on the blockchain. The blockchain records information about the token, but storing large files directly onchain is usually expensive and inefficient.

Instead, many NFTs use something called **metadata**.

Metadata is information describing the token. It might include the artwork's name, a description, attributes, and a reference to the media file. For ERC-721 tokens, a common method is to use a function called `tokenURI`, which can point to a JSON metadata file.

JSON is simply a structured text format that computers can read. And that metadata often points to another location where the actual artwork is stored. So you might have a token on Base, metadata stored through IPFS, and an image referenced by that metadata.

### **Option 1: Classic Storage**

Some projects store metadata and media using ordinary HTTPS links. For example, your NFT might reference an image hosted on a company's server or a Google Drive. This can work perfectly well until the server is taken offline, the link changes, or the service stops operating. The token may still exist, but the image or file might no longer be accessible.

### **Option 2: IPFS**

**IPFS** stands for **_InterPlanetary File System_**. Unlike conventional web addresses, IPFS identifies content using a fingerprint derived from the content itself. This fingerprint is called a **CID**, or Content Identifier. If the file changes, its CID changes too.

That's useful because it makes the content independently verifiable. But IPFS does not automatically guarantee that a file will remain available. Someone still needs to store and provide it. This is why you will hear the term _pinning_. A pinned file is kept available by an IPFS node or a storage service.

If nobody continues hosting the data, the file may eventually become inaccessible. So IPFS helps verify what a file is. Its continued availability still needs attention.

### **Option 3: Arweave**

**Arweave** takes another approach. It is designed for long-term data storage through a system where users generally pay once to store information, rather than relying on a conventional monthly hosting subscription.

The network uses economic incentives to support long-term retention. For creative archives, this is an interesting model because the intention is to preserve information beyond the life of an individual website or company.

But it is still a technical and economic system, not a supernatural guarantee that a file will survive absolutely everything.

### **Option 4: Fully onchain storage**

There are also NFTs whose artwork or metadata is generated or stored directly onchain. For example, some projects use SVG graphics (such as [CryptoPunks](https://www.larvalabs.com/writing/2021-8-18-18-0/on-chain-cryptopunks)) or encoded instructions that can recreate the artwork.

This reduces reliance on external file hosting, although the exact level of permanence still depends on the contract's design. It can also be more expensive and is not practical for every kind of creative work.

A complex 3D model or high-resolution editorial photograph presents different storage requirements from a small generative SVG. And that distinction matters.

* * *

**Why Should Creators Care?**
-----------------------------

Because minting a token and preserving the work connected to it are two different responsibilities. This became particularly relevant to me when working with digital certificates for objects from my own archive.

A token can establish a public record connected to a physical object. But the relationship between the object, its documentation, its creator, and the person holding the token still needs to be designed and maintained.

For a creative archive, an authenticity certificate, a fashion collection, or an editorial intended to survive beyond a single platform, I would ask three questions before minting:

1.  **Where are the metadata and files stored?**
    
2.  **Who is responsible for keeping them accessible?**
    
3.  **Can the metadata or its destination be changed later, and who has permission to do that?**
    

That last question is especially important. Even when an image is stored on IPFS, a smart contract may allow the token's metadata reference to be updated. So the storage technology alone does not tell you whether the NFT's content is fixed.

The answers are rarely as visible as the Mint button. But they are considerably more important.

* * *

**Three Things Minting Does Not Do**
------------------------------------

There are also a few misconceptions worth clearing up:

### **1-Minting does not automatically transfer copyright.**

Owning a token does not necessarily mean owning the intellectual property rights to the work it represents. Those rights depend on applicable law, agreements, and any license attached to the work.

### **2-Minting does not prove you created the artwork.**

A blockchain can record that a particular address minted a token at a particular time. It cannot independently establish that the person controlling that address created the underlying image or had permission to mint it. That requires additional evidence, context, and a trustworthy connection between the creator and the address.

### **3-Minting does not make something valuable.**

I think this one explains itself. Which means scarcity can be programmed. Demand cannot.

* * *

**And Who Pays for All This?**
------------------------------

**Not every minting process charges the same person.**

In some cases, creators mint tokens in advance and pay the transaction fees. In others, buyers mint directly from a collection's contract and cover the cost themselves.

There is also a process commonly called **lazy minting**.

Depending on the implementation, a creator can prepare a token or sign an authorization offchain, while the actual onchain mint happens later, often when someone buys it (minting on-demand).

Some platforms also sponsor gas fees, so users can interact without paying the network fee directly. Always check what your platform actually supports before following an old tutorial.

* * *

**Back to the Zero Address**
----------------------------

Remember the zero address from the beginning?

In a typical ERC-721 mint, the token's first recorded transfer comes from that address. While it's a technical convention, it tells us something useful:

The blockchain can record when a token came into existence, which contract created it, and which address received it. That record is not the same thing as the creation of the artwork itself.

A photograph might have been taken ten years earlier. A garment might have existed physically before anyone considered creating its digital version. An artist might have spent months developing a piece that takes seconds to mint.

None of that history is automatically included in the token. And a successful mint doesn't solve questions of storage, authenticity, copyright, or long-term access. It gives us a technical record that can support those things, provided we understand how to use it.

**For me, that's where the value of minting becomes interesting.**

Not in the green checkmark, or the idea that putting something onchain somehow makes it permanent. But in deciding **what deserves to be recorded, what that record actually proves, and what still needs to be preserved outside it.**

A blockchain can tell us when a token began. The rest of the story is still our responsibility.

And whenever you need a hand, the ALANA team and community are always here to help. Just reach out on any of our channels (listed below).

* * *

Happy Week, ALANA Adventurers!

**This article was authored by** [**Sogand Nobahar**](https://www.linkedin.com/in/sogandnobahar/)**,** **a DAO member of The ALANA Project.**

![](https://storage.googleapis.com/papyrus_images/fbdcf248ef3fd8f9c63c628dcef403b7f4baf03f538922812422849222c3a77a.avif)

* * *

**Find The ALANA Project on:**

*   [**TELEGRAM**](https://t.me/+GFQH3yhIAJc0MTcy)
    
*   [**LINKEDIN**](https://www.linkedin.com/company/the-alana-project/)
    
*   [**YOUTUBE**](https://www.youtube.com/channel/UCD15TuEOTarAN9JATOQOd1A)
    
*   [**BSKY**](https://bsky.app/profile/thealanaproject.bsky.social)
    
*   [**INSTAGRAM**](https://www.instagram.com/the_alana_project/)
    
*   [**TIKTOK**](https://www.tiktok.com/@the_alana_project)
    

* * *

**Additional Technical References**

*   [Ethereum: ERC-721 Non-Fungible Token Standard](https://eips.ethereum.org/EIPS/eip-721)
    
*   [Ethereum: Transactions](https://ethereum.org/en/developers/docs/transactions/)
    
*   [Ethereum: Gas and Fees](https://ethereum.org/en/developers/docs/gas/)
    
*   [IPFS Documentation: Persistence](https://docs.ipfs.tech/concepts/persistence/)
    
*   [Arweave: What is Arweave?](https://docs.ar.io/learn/what-is-arweave/)
    
*   [Base Documentation: Network Fees](https://docs.base.org/chain/fees)
    
*   [Unlock Protocol](https://unlock-protocol.com/)