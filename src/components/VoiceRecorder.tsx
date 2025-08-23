/**
 * VoiceRecorder Component
 * Uses the simplified voice recording and transcription services.
 */
'use client';
import React, { useState, useEffect } from 'react';
// Import the NEW simplified service
import { SimplifiedVoiceService, RecordingStatus } from '../services/simplifiedVoiceService'; 
import { TranscriptProcessingService } from '../services/transcriptProcessingService';
import { StickyNoteService } from '../services/miro/stickyNoteService';
import { InclusiveDesignCritiqueService } from '../services/inclusiveDesignCritiqueService';
import { Logger } from '../utils/logger';

// Log context for this module
const LOG_CONTEXT = 'VoiceRecorder';

interface VoiceRecorderProps {
  mode: 'decision' | 'response';
  onNewPoints: (points: string[]) => void;
  enableRealTimeCritique?: boolean;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  mode,
  onNewPoints,
  enableRealTimeCritique = false
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcriptionBuffer, setTranscriptionBuffer] = useState<string[]>([]);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [critiqueModeEnabled, setCritiqueModeEnabled] = useState(enableRealTimeCritique);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  // Add chunk counter to track text widget positioning
  const [chunkCounter, setChunkCounter] = useState(0);
  
  // Timer for duration display
  const [durationTimer, setDurationTimer] = useState<NodeJS.Timeout | null>(null);

  // Check for browser compatibility
  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRecordingError('Browser does not support voice recording.');
    }
  }, []);
  
  // Cleanup timer and cancel recording on unmount
  useEffect(() => {
    // This cleanup function should ONLY run when the component unmounts
    return () => {
      if (durationTimer) clearInterval(durationTimer);
      Logger.log(LOG_CONTEXT, 'Component unmounting, cancelling recording if active.');
      SimplifiedVoiceService.cancelRecording(); // Ensure recording stops if component unmounts
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // <-- EMPTY dependency array means this runs cleanup only on unmount
  
  // Update duration timer based on recording status
  useEffect(() => {
    if (isRecording) {
      const timer = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
      setDurationTimer(timer);
      
      return () => {
        clearInterval(timer);
      };
    } else {
      if (durationTimer) {
        clearInterval(durationTimer);
        setDurationTimer(null);
      }
      if (!isProcessing) {
        setRecordingDuration(0); // Reset duration when not recording or processing
      }
    }
  }, [isRecording, isProcessing]);
  
  /**
   * Handler for chunks of transcribed speech received from the service.
   */
  const handleTranscriptionChunk = async (transcription: string) => {
    if (!transcription || transcription.trim().length === 0) {
      Logger.warn(LOG_CONTEXT, 'Empty transcription chunk received, skipping');
      return;
    }

    Logger.log(LOG_CONTEXT, `Processing transcription chunk: "${transcription.substring(0, 100)}..."`);
    
    // Clean up the transcription text
    const cleanedChunk = transcription.trim();
    
    if (cleanedChunk.length === 0) {
      Logger.warn(LOG_CONTEXT, 'Cleaned chunk is empty, skipping');
      return;
    }

    try {
      // Increment chunk counter
      const currentChunkNumber = chunkCounter + 1;
      setChunkCounter(currentChunkNumber);

      // Get the frame for this mode
      const frameName = StickyNoteService.getFrameNameForMode(mode);
      const miroFrame = await StickyNoteService.ensureFrameExists(frameName);
      
      if (!miroFrame) {
        Logger.error(LOG_CONTEXT, `Failed to get or create frame: ${frameName}`);
        return;
      }

      Logger.log(LOG_CONTEXT, `Creating text widget for chunk #${currentChunkNumber} in frame: ${frameName}`);
      
      // Calculate position for this chunk (stack vertically)
      const textWidgetSpacing = 250; // Space between text widgets
      const yOffset = (currentChunkNumber - 1) * textWidgetSpacing;
      
      // Create timestamp for the chunk
      const timestamp = new Date().toLocaleTimeString();
      const chunkTitle = `Voice Chunk ${currentChunkNumber} (${timestamp})`;
      
      // Create text widget with the raw transcription
      const textWidget = await StickyNoteService.createMiroTextWidget(
        miroFrame,
        cleanedChunk,
        {
          x: miroFrame.x + 20, // Small offset from frame edge
          y: miroFrame.y + 50 + yOffset, // Position below previous chunks
          width: Math.min(miroFrame.width * 0.9, 800),
          title: chunkTitle,
          style: { 
            textAlign: 'left', 
            fontSize: 12, 
            backgroundColor: '#f0f8ff', // Light blue background for voice chunks
            borderColor: '#4a90e2',
            borderWidth: 1,
            padding: 12
          }
        }
      );
      
      if (textWidget) {
        Logger.log(LOG_CONTEXT, `Successfully created text widget for chunk #${currentChunkNumber} (ID: ${textWidget.id})`);
        
        // Add the transcription to buffer for potential final processing
        setTranscriptionBuffer(prev => [...prev, cleanedChunk]);
        
        // Call parent callback with the raw transcription if needed
        if (onNewPoints) {
          onNewPoints([cleanedChunk]);
        }
      } else {
        Logger.warn(LOG_CONTEXT, `Failed to create text widget for chunk #${currentChunkNumber}`);
      }
      
      // Run critique if enabled (on the raw chunk, not processed points)
      if (critiqueModeEnabled && mode === 'decision') {
        Logger.log(LOG_CONTEXT, 'Running critique on raw transcription chunk...');
        InclusiveDesignCritiqueService.analyzeAndCritique(cleanedChunk)
          .catch(err => Logger.error(LOG_CONTEXT, 'Chunk critique error:', err));
      }
      
    } catch (error) {
      Logger.error(LOG_CONTEXT, 'Error processing transcription chunk:', error);
    }
  };

  /**
   * Handler for recording errors from the service.
   */
  const handleRecordingError = (error: string) => {
    Logger.error(LOG_CONTEXT, `Recording error: ${error}`);
    setRecordingError(error);
    setIsRecording(false);
    setIsProcessing(false);
  };

  /**
   * Start recording using SimplifiedVoiceService.
   */
  const startRecording = async () => {
    try {
      setRecordingError(null);
      setIsRecording(true);
      setIsProcessing(false);
      setTranscriptionBuffer([]);
      
      // Reset chunk counter when starting new recording
      setChunkCounter(0);

      Logger.log(LOG_CONTEXT, 'Starting voice recording with 20-second chunks for text widgets...');

      const started = await SimplifiedVoiceService.startRecording({
        onTranscription: handleTranscriptionChunk,
        onError: handleRecordingError,
        chunkInterval: 20000 // Use 20-second chunks
      });

      if (!started) {
        handleRecordingError('Failed to start recording service');
      }
    } catch (error) {
      Logger.error(LOG_CONTEXT, 'Error starting recording:', error);
      handleRecordingError(error instanceof Error ? error.message : 'Unknown error starting recording');
    }
  };

  const handleStopRecording = async () => {
    Logger.log(LOG_CONTEXT, 'Stop button clicked');
    
    try {
      setIsProcessing(true);
      Logger.log(LOG_CONTEXT, 'Stopping voice recording...');
      
      const finalResult = await SimplifiedVoiceService.stopRecording();
      
      if (finalResult.error) {
        handleRecordingError(`Recording error: ${finalResult.error}`);
      } else {
        Logger.log(LOG_CONTEXT, `Recording completed successfully. Total chunks processed: ${chunkCounter}`);
        
        // Optionally create a summary text widget with all transcriptions
        if (transcriptionBuffer.length > 0) {
          const fullTranscript = transcriptionBuffer.join('\n\n');
          const frameName = StickyNoteService.getFrameNameForMode(mode);
          const miroFrame = await StickyNoteService.ensureFrameExists(frameName);
          
          if (miroFrame) {
            Logger.log(LOG_CONTEXT, 'Creating summary text widget with full transcript...');
            
            // Position summary at the bottom of all chunks
            const summaryYOffset = (chunkCounter + 1) * 250;
            
            await StickyNoteService.createMiroTextWidget(
              miroFrame,
              `📝 RECORDING \n\n--- FULL TRANSCRIPT ---\n\n${fullTranscript}`,
              {
                x: miroFrame.x + 20,
                y: miroFrame.y + 50 + summaryYOffset,
                width: Math.min(miroFrame.width * 0.9, 800),
                title: `Recording Summary - ${new Date().toLocaleTimeString()}`,
                style: { 
                  textAlign: 'left', 
                  fontSize: 11, 
                  backgroundColor: '#fff3cd', // Light yellow for summary
                  borderColor: '#ffc107',
                  borderWidth: 2,
                  padding: 15
                }
              }
            );
          }
        }
        
        // Run final critique if needed
        if (critiqueModeEnabled && mode === 'decision' && transcriptionBuffer.length > 0) {
          const fullTranscript = transcriptionBuffer.join(' ');
          Logger.log(LOG_CONTEXT, 'Running final critique on complete transcript...');
          InclusiveDesignCritiqueService.analyzeAndCritique(fullTranscript)
            .catch(err => Logger.error(LOG_CONTEXT, 'Final critique error:', err));
        }
      }
    } catch (error) {
      Logger.error(LOG_CONTEXT, 'Error stopping recording:', error);
      handleRecordingError(error instanceof Error ? error.message : 'Unknown error stopping recording');
    } finally {
      setIsRecording(false);
      setIsProcessing(false);
    }
  };
  
  /** Toggle critique mode */
  const handleToggleCritiqueMode = () => {
    setCritiqueModeEnabled(prev => !prev);
  };
  
  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  // Use the state variables directly - no need to redeclare
  const errorMessage = recordingError;

  return (
    <div className="voice-recorder" style={{ width: '100%' }}>
      {/* Main recording button */}
      <button
        onClick={isRecording ? handleStopRecording : startRecording}
        disabled={isProcessing} // Disable only when actively processing the final blob
        className={`button ${isRecording ? 'button-danger' : 'button-primary'}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: '8px',
          width: '100%',
          padding: '8px 10px',
          borderRadius: '6px',
          border: 'none',
          backgroundColor: isRecording ? '#e74c3c' : (isProcessing ? '#cccccc' : '#4299e1'), // Grey out when processing
          color: 'white',
          fontWeight: 600,
          fontSize: '14px',
          cursor: isProcessing ? 'not-allowed' : 'pointer',
          transition: 'all 0.2s ease',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          marginBottom: (mode === 'decision' || errorMessage) ? '10px' : '0'
        }}
      >
        {isProcessing ? (
          // Processing state UI
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              display: 'inline-block',
              width: '14px',
              height: '14px',
              minWidth: '14px',
              borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.3)',
              borderTop: '2px solid #fff',
              animation: 'spin 1s linear infinite'
            }}></span>
            Processing...
          </div>
        ) : isRecording ? (
          // Recording state UI
          <>
            <span style={{ 
              display: 'inline-block',
              width: '14px',
              height: '14px',
              minWidth: '14px',
              backgroundColor: '#fff',
              borderRadius: '50%',
              animation: 'pulse 1.5s infinite'
            }}></span>
            Stop ({formatTime(recordingDuration)})
          </>
        ) : (
          // Idle state UI
          <>
            <span style={{ 
              display: 'inline-block',
              width: '14px',
              height: '14px',
              minWidth: '14px',
              backgroundColor: '#fff',
              borderRadius: '50%'
            }}></span>
            {mode === 'decision' ? 'Record Design Thoughts' : 'Record Response'}
          </>
        )}
      </button>
      
      {/* Error message display */}
      {errorMessage && (
        <div style={{
          padding: '8px 12px',
          backgroundColor: '#FEECF0',
          color: '#CC0F35',
          borderRadius: '4px',
          fontSize: '14px',
          marginBottom: '10px',
          borderLeft: '3px solid #CC0F35'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>⚠️</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}
      
      {/* Critique mode toggle (UI remains the same) */}
      {mode === 'decision' && (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          padding: '8px 10px',
          backgroundColor: 'white',
          borderRadius: '8px',
          border: '1px solid #e6e6e6'
        }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ 
              fontSize: '13px',
              color: '#555',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <span style={{ 
                color: critiqueModeEnabled ? '#9b59b6' : '#7f8c8d',
                fontSize: '15px'
              }}>🔍</span>
              Real-time design critique
            </span>
          </div>
          <label className="toggle-switch" style={{ 
            position: 'relative', 
            display: 'inline-block', 
            width: '45px', 
            height: '22px',
            flexShrink: 0
          }}>
            <input 
              type="checkbox" 
              checked={critiqueModeEnabled}
              onChange={handleToggleCritiqueMode}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span style={{
              position: 'absolute',
              cursor: 'pointer',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: critiqueModeEnabled ? '#9b59b6' : '#e0e0e0',
              borderRadius: '34px',
              transition: '0.3s',
            }}>
              <div style={{
                position: 'absolute',
                content: '',
                height: '18px',
                width: '18px',
                left: critiqueModeEnabled ? '24px' : '2px',
                bottom: '2px',
                backgroundColor: 'white',
                borderRadius: '50%',
                transition: '0.3s',
              }} />
            </span>
          </label>
        </div>
      )}
    </div>
  );
}; 