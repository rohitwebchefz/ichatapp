import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const VideoCall = forwardRef(function VideoCall({ socket }, ref) {
  const [status, setStatus] = useState("idle"); // idle | calling | incoming | active
  const pc = useRef(null);
  const peer = useRef(null);
  const offerRef = useRef(null);
  const stream = useRef(null);
  const queue = useRef([]);
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);

  const cleanup = () => {
    pc.current?.close();
    stream.current?.getTracks().forEach((t) => t.stop());
    pc.current = peer.current = offerRef.current = stream.current = null;
    queue.current = [];
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setStatus("idle");
  };

  const endCall = () => {
    if (peer.current) socket.emit("call:end", { to: peer.current });
    cleanup();
  };

  const createPeer = async (id) => {
    const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    if (peer.current !== id) {
      media.getTracks().forEach((t) => t.stop()); // call was cancelled
      return null;
    }
    stream.current = media;
    localVideo.current.srcObject = media;

    const conn = new RTCPeerConnection(ICE);
    media.getTracks().forEach((t) => conn.addTrack(t, media));
    conn.onicecandidate = (e) => {
      if (e.candidate) socket.emit("call:ice", { to: id, candidate: e.candidate });
    };
    conn.ontrack = (e) => (remoteVideo.current.srcObject = e.streams[0]);
    conn.onconnectionstatechange = () => {
      if (conn.connectionState === "failed") endCall();
    };
    pc.current = conn;
    return conn;
  };

  const flushQueue = async () => {
    const items = queue.current.filter((c) => c.from === peer.current);
    queue.current = [];
    for (const c of items) await pc.current.addIceCandidate(c.candidate);
  };

  const startCall = async (id) => {
    if (peer.current) return;
    peer.current = id;
    setStatus("calling");
    try {
      const conn = await createPeer(id);
      if (!conn) return;
      const offer = await conn.createOffer();
      await conn.setLocalDescription(offer);
      socket.emit("call:offer", { to: id, offer });
    } catch (err) {
      alert("Camera/mic error: " + err.message);
      cleanup();
    }
  };

  const acceptCall = async () => {
    const id = peer.current;
    setStatus("active");
    try {
      const conn = await createPeer(id);
      if (!conn) return;
      await conn.setRemoteDescription(offerRef.current);
      await flushQueue();
      const answer = await conn.createAnswer();
      await conn.setLocalDescription(answer);
      socket.emit("call:answer", { to: id, answer });
    } catch (err) {
      alert("Camera/mic error: " + err.message);
      endCall();
    }
  };

  useImperativeHandle(ref, () => ({ startCall }));

  useEffect(() => {
    if (!socket) return;

    const onOffer = ({ from, offer }) => {
      if (peer.current) return socket.emit("call:end", { to: from }); // busy
      peer.current = from;
      offerRef.current = offer;
      setStatus("incoming");
    };
    const onAnswer = async ({ from, answer }) => {
      if (from !== peer.current || !pc.current) return;
      await pc.current.setRemoteDescription(answer);
      await flushQueue();
      setStatus("active");
    };
    const onIce = async ({ from, candidate }) => {
      if (from === peer.current && pc.current?.remoteDescription) {
        await pc.current.addIceCandidate(candidate);
      } else {
        queue.current.push({ from, candidate });
      }
    };
    const onEnd = ({ from }) => from === peer.current && cleanup();
    const onHandled = () => offerRef.current && !pc.current && cleanup();

    const events = {
      "call:offer": onOffer,
      "call:answer": onAnswer,
      "call:ice": onIce,
      "call:end": onEnd,
      "call:handled": onHandled,
    };
    Object.entries(events).forEach(([name, fn]) => socket.on(name, fn));
    return () => {
      Object.entries(events).forEach(([name, fn]) => socket.off(name, fn));
      cleanup();
    };
  }, [socket]);

  return (
    <div style={{ display: status === "idle" ? "none" : "flex", position: "fixed", inset: 0,
      zIndex: 9999, background: "#000d", color: "#fff", flexDirection: "column",
      alignItems: "center", justifyContent: "center", gap: 12 }}>
      <p>{status === "incoming" ? "Incoming video call" : status === "calling" ? "Calling..." : "On call"}</p>
      <video ref={remoteVideo} autoPlay playsInline style={{ width: "90%", maxHeight: "60vh" }} />
      <video ref={localVideo} autoPlay playsInline muted style={{ width: 160 }} />
      <div style={{ display: "flex", gap: 12 }}>
        {status === "incoming" && <button onClick={acceptCall}>Accept</button>}
        <button onClick={endCall}>{status === "incoming" ? "Reject" : "End call"}</button>
      </div>
    </div>
  );
});

export default VideoCall;