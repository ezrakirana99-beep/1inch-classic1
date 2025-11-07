
import React, {useState, useEffect} from 'react';
import { ethers } from 'ethers';

const ROUTER = '0x111111125421cA6dc452d289314280a0f8842A65';

const NETWORKS = {
  polygon: { chainId: 137, name: 'Polygon' },
  bsc: { chainId: 56, name: 'BSC' },
  arbitrum: { chainId: 42161, name: 'Arbitrum' },
  optimism: { chainId: 10, name: 'Optimism' }
};

export default function App(){
  const [account, setAccount] = useState(null);
  const [network, setNetwork] = useState('polygon');
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [orderJson, setOrderJson] = useState('');
  const [signature, setSignature] = useState('');
  const [erc20, setErc20] = useState('');
  const [approveStatus, setApproveStatus] = useState('');
  const [status, setStatus] = useState('Ready');

  useEffect(()=>{},[]);

  async function connect(){
    if(!window.ethereum) return alert('Please install MetaMask');
    const p = new ethers.BrowserProvider(window.ethereum);
    await p.send('eth_requestAccounts', []);
    const s = await p.getSigner();
    const addr = await s.getAddress();
    setProvider(p); setSigner(s); setAccount(addr);
    setStatus('Connected ' + addr);
  }

  function setNet(e){ setNetwork(e.target.value); }

  async function approve(){
    if(!signer) return alert('Connect wallet first');
    if(!erc20) return alert('Enter token address to approve');
    try{
      const token = new ethers.Contract(erc20, ['function approve(address,uint256) public returns (bool)'], signer);
      const tx = await token.approve(ROUTER, ethers.MaxUint256);
      setApproveStatus('Approve tx sent: ' + tx.hash);
      await tx.wait();
      setApproveStatus('Approved');
    }catch(e){
      console.error(e); setApproveStatus('Approve failed: ' + (e.message || e));
    }
  }

  // Maker: sign order in-browser using EIP-712 (assumes order JSON fields)
  async function signOrder(){
    if(!signer) return alert('Connect wallet to sign');
    if(!orderJson) return alert('Paste order JSON to sign');
    let order;
    try{ order = JSON.parse(orderJson); }catch(e){ return alert('Invalid JSON'); }
    const domain = {
      name: '1inch Limit Order Protocol', version: '2',
      chainId: NETWORKS[network].chainId,
      verifyingContract: ROUTER
    };
    const types = {
      Order: [
        { name: 'salt', type: 'uint256' },
        { name: 'makerAsset', type: 'address' },
        { name: 'takerAsset', type: 'address' },
        { name: 'maker', type: 'address' },
        { name: 'receiver', type: 'address' },
        { name: 'allowedSender', type: 'address' },
        { name: 'makingAmount', type: 'uint256' },
        { name: 'takingAmount', type: 'uint256' },
        { name: 'offsets', type: 'uint256' },
        { name: 'interactions', type: 'bytes' }
      ]
    };
    // ensure maker field exists or use current signer
    if(!order.maker) order.maker = await signer.getAddress();
    if(!order.receiver) order.receiver = order.maker;
    try{
      const sig = await signer._signTypedData(domain, types, order);
      setSignature(sig);
      setStatus('Order signed');
    }catch(e){
      console.error(e); setStatus('Sign failed: ' + (e.message||e));
    }
  }

  // Taker: fillOrder call
  async function fillOrder(){
    if(!signer) return alert('Connect wallet first');
    if(!orderJson || !signature) return alert('Order JSON and signature required');
    let order;
    try{ order = JSON.parse(orderJson); }catch(e){ return alert('Invalid order JSON'); }
    // load ABI minimal with fillOrder
    const abi = [
      'function fillOrder((uint256,address,address,address,address,address,uint256,uint256,uint256,bytes), bytes, bytes, uint256, uint256, uint256) payable returns (uint256, uint256)'
    ];
    const contract = new ethers.Contract(ROUTER, abi, signer);
    const tuple = [
      BigInt(order.salt || 0),
      order.makerAsset,
      order.takerAsset,
      order.maker,
      order.receiver,
      order.allowedSender || '0x0000000000000000000000000000000000000000',
      BigInt(order.makingAmount || 0),
      BigInt(order.takingAmount || 0),
      BigInt(order.offsets || 0),
      order.interactions || '0x'
    ];
    try{
      setStatus('Sending fillOrder...');
      const tx = await contract.fillOrder(tuple, signature, '0x', tuple[6], tuple[7], 0, { gasLimit: 1200000 });
      setStatus('Tx sent: ' + tx.hash);
      await tx.wait();
      setStatus('Order filled: ' + tx.hash);
    }catch(e){
      console.error(e); setStatus('fillOrder failed: ' + (e.message||e));
    }
  }

  return (
    <div className="wrapper">
      <nav>
        <h2>1inch Classic — {NETWORKS[network].name}</h2>
        <div>
          <select value={network} onChange={setNet}>
            {Object.keys(NETWORKS).map(k=> <option key={k} value={k}>{NETWORKS[k].name}</option>)}
          </select>
          {account ? <span style={{marginLeft:12}}>{account.slice(0,6)}...{account.slice(-4)}</span> : <button onClick={connect} className="btn">Connect Wallet</button>}
        </div>
      </nav>

      <div className="panel">
        <h3>Limit Order (maker & taker)</h3>
        <p className="small">Paste order JSON below (maker) or create and sign in-browser.</p>
        <textarea rows={8} value={orderJson} onChange={e=>setOrderJson(e.target.value)} placeholder='{"salt":123,...}' style={{width:'100%',padding:10,borderRadius:8}}></textarea>
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button onClick={signOrder} className="btn">Sign Order (maker)</button>
          <button onClick={fillOrder} className="btn">Fill Order (taker)</button>
        </div>
        <div style={{marginTop:8}}>
          <label>Signature:</label>
          <input value={signature} onChange={e=>setSignature(e.target.value)} style={{width:'100%',padding:8,borderRadius:8}} placeholder='0x...' />
        </div>
        <hr style={{margin:'12px 0'}} />
        <h4>Approve token (taker)</h4>
        <div className="form-row">
          <input placeholder="Token address to approve" value={erc20} onChange={e=>setErc20(e.target.value)} />
          <button onClick={approve} className="btn">Approve</button>
        </div>
        <div className="small">Approve status: {approveStatus}</div>
        <div style={{marginTop:12}} className="small">Status: {status}</div>
      </div>

      <footer style={{marginTop:20}}>Ready — upload to GitHub Pages and run. Contract: {ROUTER}</footer>
    </div>
  );
}
