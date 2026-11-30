"use client";
/* 계정 관리 (프로토타입 account). 계정 만들기·비밀번호 바꾸기는 API가 없다 (ADR 0025: 서버 명령으로만) */
import { useAdmin } from "@/components/admin/shell";

export default function Account() {
  const { me, logout } = useAdmin();
  return (
    <>
      <div className="panel admin-form">
        <h2>로그인한 계정</h2>
        <p className="sub" style={{ marginBottom: 15 }}>{me.username}</p>
        <p className="hint">
          비밀번호를 바꾸거나 다른 기기의 로그인을 모두 끊어야 하면 운영자에게 알려 주세요.
          보안을 위해 계정 관리는 서버에서만 할 수 있어요.
        </p>
      </div>
      <div className="panel">
        <h2>로그아웃</h2>
        <p className="sub" style={{ marginBottom: 15 }}>이 기기에서 로그아웃해요. 로그인은 14일 동안 유지돼요.</p>
        <button className="btn danger" type="button" onClick={logout}>로그아웃</button>
      </div>
    </>
  );
}
