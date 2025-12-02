import React, { useState, useRef } from 'react';
import { X, Save, Upload, CheckCircle, AlertCircle, Eye, EyeOff, ShieldCheck, Download, Key, Loader2 } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";

interface ApiKeyManagerProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveKey: (key: string) => void;
}

// Crypto Utils
const generateKey = async (password: string, salt: Uint8Array) => {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw", 
    enc.encode(password), 
    "PBKDF2", 
    false, 
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

export const ApiKeyManager: React.FC<ApiKeyManagerProps> = ({ isOpen, onClose, apiKey, onSaveKey }) => {
  const [currentKey, setCurrentKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [password, setPassword] = useState('');
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [fileStatus, setFileStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    if (!currentKey) {
      setTestStatus('error');
      setStatusMessage('API Key를 입력해주세요.');
      return;
    }
    
    setTestStatus('loading');
    try {
      const ai = new GoogleGenAI({ apiKey: currentKey });
      // Try a lightweight model call to verify the key
      await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: 'Test connection',
      });
      setTestStatus('success');
      setStatusMessage('연결 성공! 유효한 API Key입니다.');
      onSaveKey(currentKey);
    } catch (e: any) {
      setTestStatus('error');
      setStatusMessage(`연결 실패: ${e.message || '알 수 없는 오류'}`);
    }
  };

  const handleSaveToFile = async () => {
    if (!currentKey || !password) {
      setFileStatus('error');
      setStatusMessage('저장하려면 API Key와 비밀번호가 필요합니다.');
      return;
    }

    try {
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const key = await generateKey(password, salt);
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const enc = new TextEncoder();
      
      const encryptedData = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        enc.encode(JSON.stringify({ googleApiKey: currentKey }))
      );

      // Pack salt + iv + data
      const blob = new Blob([salt, iv, new Uint8Array(encryptedData)], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = 'study-together-keys.enc';
      a.click();
      
      URL.revokeObjectURL(url);
      setFileStatus('success');
      setStatusMessage('암호화된 키 파일이 저장되었습니다.');
    } catch (e) {
      console.error(e);
      setFileStatus('error');
      setStatusMessage('파일 저장 중 오류가 발생했습니다.');
    }
  };

  const handleLoadFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !password) {
      setFileStatus('error');
      setStatusMessage(file ? '복호화를 위해 비밀번호를 입력해주세요.' : '파일을 선택해주세요.');
      if (file && !password) {
          // Reset file input so user can try again
          e.target.value = '';
      }
      return;
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const salt = new Uint8Array(arrayBuffer.slice(0, 16));
      const iv = new Uint8Array(arrayBuffer.slice(16, 28));
      const data = new Uint8Array(arrayBuffer.slice(28));

      const key = await generateKey(password, salt);
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        data
      );

      const dec = new TextDecoder();
      const json = JSON.parse(dec.decode(decryptedBuffer));
      
      if (json.googleApiKey) {
        setCurrentKey(json.googleApiKey);
        onSaveKey(json.googleApiKey);
        setFileStatus('success');
        setStatusMessage('키를 성공적으로 불러왔습니다.');
      } else {
        throw new Error("Invalid key file format");
      }
    } catch (e) {
      console.error(e);
      setFileStatus('error');
      setStatusMessage('복호화 실패: 비밀번호가 틀리거나 손상된 파일입니다.');
    }
    
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-gray-800 border border-gray-600 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700 bg-gray-800/50">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Key className="text-blue-400" size={20} />
            API Key 관리
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          
          {/* API Key Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300">Google Gemini API Key</label>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={currentKey}
                onChange={(e) => setCurrentKey(e.target.value)}
                placeholder="AI Studio에서 발급받은 키 입력..."
                className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg pl-3 pr-10 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
              />
              <button
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-200"
              >
                {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p className="text-xs text-gray-500">
              * 키는 브라우저 메모리에만 임시 저장되며 서버로 전송되지 않습니다.
            </p>
          </div>

          {/* Test Button */}
          <button
            onClick={handleTestConnection}
            disabled={testStatus === 'loading' || !currentKey}
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg font-medium transition-all ${
              testStatus === 'success' 
                ? 'bg-green-600 hover:bg-green-700 text-white' 
                : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 disabled:cursor-not-allowed'
            }`}
          >
            {testStatus === 'loading' ? (
              <Loader2 className="animate-spin" size={18} />
            ) : testStatus === 'success' ? (
              <CheckCircle size={18} />
            ) : (
              <ShieldCheck size={18} />
            )}
            {testStatus === 'loading' ? '연결 확인 중...' : '연결 테스트'}
          </button>

          {/* External Management Section */}
          <div className="pt-4 border-t border-gray-700">
            <h3 className="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
              <Download size={16} /> 외부 저장소 관리 (로컬 드라이브)
            </h3>
            
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">암호화/복호화 비밀번호</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="파일 보호용 비밀번호 입력"
                  className="w-full bg-gray-900/50 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={handleSaveToFile}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 border border-gray-500 rounded-lg text-sm text-gray-200 transition-colors"
                >
                  <Save size={16} />
                  PC에 저장
                </button>
                <div className="relative">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".enc"
                    onChange={handleLoadFromFile}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <button
                    className="w-full h-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 border border-gray-500 rounded-lg text-sm text-gray-200 transition-colors pointer-events-none"
                  >
                    <Upload size={16} />
                    파일 불러오기
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Status Message */}
          {(testStatus !== 'idle' || fileStatus !== 'idle') && (
            <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
              (testStatus === 'error' || fileStatus === 'error') 
                ? 'bg-red-900/30 text-red-200 border border-red-800' 
                : 'bg-green-900/30 text-green-200 border border-green-800'
            }`}>
              {(testStatus === 'error' || fileStatus === 'error') ? (
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
              ) : (
                <CheckCircle size={16} className="mt-0.5 shrink-0" />
              )}
              <p>{statusMessage}</p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
